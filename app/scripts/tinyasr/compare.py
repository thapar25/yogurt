"""Compares TinyASR with the transcript Yogurt saved for a meeting. See README.md.

Everything stays on this computer. Only counts and scores are printed; --show prints what was said too.
"""
import argparse
import gzip
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).parent
REPO, REVISION = "TelegramMessenger/TinyASR", "0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239"
RATE, PAD_MS = 16000, 150
INDIC = r"[\u0900-\u0dff]"
BRACKETS = re.compile(rf"\([^()]*{INDIC}[^()]*\)")


def arguments():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("meeting", nargs="?", default="", help="start of the meeting's id (default: the newest finished one)")
    p.add_argument("--profile", type=Path, default=os.environ.get("YOGURT_USER_DATA"), help="Yogurt's data folder (default: YOGURT_USER_DATA)")
    p.add_argument("--pack", action="append", metavar="PACK:LANGUAGE", help="TinyASR model and language; repeat for more (default: en-ru-uk:en and hi-mr-ur:hi)")
    p.add_argument("--referee", action="store_true", help="score the English lines against Whisper large-v3 (needs faster-whisper and transformers)")
    p.add_argument("--show", action="store_true", help="print the lines themselves: private, don't paste them anywhere")
    a = p.parse_args()
    if not a.profile:
        p.error("say where Yogurt's data is: --profile or YOGURT_USER_DATA")
    a.pack = [tuple(x.split(":", 1)) for x in a.pack or ["en-ru-uk:en", "hi-mr-ur:hi"]]
    if any(len(x) != 2 for x in a.pack):
        p.error("--pack takes PACK:LANGUAGE, such as hi-mr-ur:hi")
    return a


def saved_lines(profile, start):
    db = sqlite3.connect(f"{(profile / 'yogurt.db').resolve().as_uri()}?mode=ro", uri=True)
    try:
        ids = [r[0] for r in db.execute("select id from meetings where state = 'done' and substr(id, 1, ?) = ? order by started_at desc", (len(start), start))]
        if not ids:
            sys.exit("no finished meeting with that id")
        if start and len(ids) > 1:
            sys.exit("more than one meeting starts with that id")
        rows = db.execute("select track, start_ms, end_ms, text from segments where meeting_id = ? order by start_ms", (ids[0],)).fetchall()
    finally:
        db.close()
    return ids[0], [dict(id=i, track=t, start=s, end=e, yogurt=x) for i, (t, s, e, x) in enumerate(rows)]


def decode(folder, track, out):
    source = next((f for f in (folder / f"{track}.ogg", folder / f"{track}.wav") if f.exists()), None)
    if not source:
        sys.exit(f"the meeting's {track} recording is no longer on this computer")
    subprocess.run(["ffmpeg", "-v", "error", "-i", source, "-ar", str(RATE), "-ac", "1", "-f", "f32le", out], check=True)


def unpacked(name, tmp):
    from huggingface_hub import hf_hub_download
    out = tmp / name
    if not out.exists():
        out.write_bytes(gzip.decompress(Path(hf_hub_download(REPO, f"models/{name}.gz", revision=REVISION)).read_bytes()))
    return out


def read_with(pack, language, tmp):
    out = tmp / f"{pack}.{language}.tsv"
    run = subprocess.run(["cargo", "run", "--release", "--quiet", "--locked", "--manifest-path", HERE / "Cargo.toml", "--",
                          unpacked(f"{pack}.tzf", tmp), unpacked("silero_vad.onnx", tmp), language, tmp / "lines.tsv", out],
                         check=True, stdout=subprocess.PIPE, text=True)
    rows = (r.split("\t", 1) for r in out.read_text(encoding="utf8").splitlines())
    return {int(i): said.strip() for i, said in rows}, float(run.stdout)


def referee(lines, tmp):
    """Whisper's reading of each line, for the lines it is sure are English."""
    import numpy as np
    import torch
    from faster_whisper import WhisperModel
    gpu = torch.cuda.is_available()
    model = WhisperModel("large-v3", device="cuda" if gpu else "cpu", compute_type="float16" if gpu else "int8")
    tracks = {t: np.fromfile(tmp / f"{t}.f32", dtype="<f4") for t in {m["track"] for m in lines}}
    said = {}
    for m in lines:
        if re.search(INDIC, m["yogurt"]):
            continue
        audio = tracks[m["track"]][m["from"]:m["to"]]
        if not len(audio) or dict(model.detect_language(audio)[2]).get("en", 0) <= 0.8:
            continue
        parts, _ = model.transcribe(audio, language="en", condition_on_previous_text=False, without_timestamps=True)
        said[m["id"]] = " ".join(p.text.strip() for p in parts)
    return said


def edits(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        new = [i]
        for j, y in enumerate(b, 1):
            new.append(min(row[j] + 1, new[-1] + 1, row[j - 1] + (x != y)))
        row = new
    return row[-1]


def main():
    a = arguments()
    sys.stdout.reconfigure(encoding="utf8")
    meeting, lines = saved_lines(a.profile, a.meeting)
    if not lines:
        sys.exit("that meeting has no lines")
    with tempfile.TemporaryDirectory(prefix="tinyasr-") as t:
        tmp = Path(t)
        for track in {m["track"] for m in lines}:
            decode(a.profile / "meetings" / meeting, track, tmp / f"{track}.f32")
        for m in lines:
            m["from"], m["to"] = max(0, m["start"] - PAD_MS) * RATE // 1000, (m["end"] + PAD_MS) * RATE // 1000
        (tmp / "lines.tsv").write_text("".join(f"{m['id']}\t{tmp / m['track']}.f32\t{m['from']}\t{m['to']}\n" for m in lines), encoding="utf8")

        # Yogurt's lines without the original script in brackets, which says the same words again
        read = {"yogurt": {m["id"]: BRACKETS.sub("", m["yogurt"]).strip() for m in lines}}
        took = {}
        for pack, language in a.pack:
            name = f"{pack}:{language}"
            read[name], took[name] = read_with(pack, language, tmp)
        judge = referee(lines, tmp) if a.referee else {}

    indic = [m["id"] for m in lines if re.search(INDIC, m["yogurt"])]
    print(f"{len(lines)} lines, {len(indic)} with an Indian language, {sum(m['end'] - m['start'] for m in lines) / 60000:.0f} min of speech\n")
    print(f"{'':22}{'blank':>7}{'blank Indic':>13}{'words':>8}{'seconds':>9}")
    for name, said in read.items():
        print(f"{name:22}{sum(not s for s in said.values()):>7}{sum(not said[i] for i in indic):>13}"
              f"{sum(len(s.split()) for s in said.values()):>8}{took.get(name, ''):>9}")
    if a.referee:
        from transformers.models.whisper.english_normalizer import EnglishTextNormalizer
        plain = EnglishTextNormalizer({})
        total = sum(len(plain(s).split()) for s in judge.values())
        print(f"\nEnglish words that differ from Whisper large-v3 ({len(judge)} lines, {total} words)")
        for name, said in read.items():
            wrong = sum(edits(plain(s).split(), plain(said[i]).split()) for i, s in judge.items())
            print(f"{name:22}{100 * wrong / max(total, 1):>6.1f}%")
    if a.show:
        for m in lines:
            print(f"\n{m['track']} {m['start'] / 1000:.1f}s")
            for name, said in {**read, "whisper": judge}.items():
                if m["id"] in said:
                    print(f"  {name}: {said[m['id']]}")


if __name__ == "__main__":
    main()

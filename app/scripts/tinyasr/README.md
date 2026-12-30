# TinyASR comparison

Reads a meeting you recorded with [TinyASR](https://huggingface.co/TelegramMessenger/TinyASR) and compares it with the
transcript Yogurt saved. An experiment: the app does not use TinyASR.

Needs Rust, ffmpeg and Python with `huggingface_hub`. `--referee` also needs `faster-whisper`, `transformers` and
`torch`, and uses the graphics card when there is one.

```bash
python compare.py --profile <Yogurt's data folder>             # the newest finished meeting
python compare.py <start of a meeting id> --referee            # with YOGURT_USER_DATA set
python compare.py --pack en-es-it-pt:en --pack gu-bn-pa-si-or-as:pa
```

It prints counts and scores only. `--show` prints what was said as well: keep that, and anything else from a meeting,
out of commits, issues and pull requests. The meeting is only read, and the working files are deleted at the end.

What the numbers mean:

- **blank**: lines Yogurt has words for and the model returned nothing.
- **English words that differ**: against Whisper large-v3, which makes mistakes too. Good for comparing models, not an
  error rate. Hindi is not scored this way, since Whisper is not reliable enough on Hindi mixed with English.
- The audio is cut where Yogurt's lines start and end, which may favour Yogurt a little.

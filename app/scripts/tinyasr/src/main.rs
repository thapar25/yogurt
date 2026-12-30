//! Reads the lines of a recording with TinyASR. Used by compare.py, which writes the files it takes:
//! `tinyasr-lines <model.tzf> <silero_vad.onnx> <language> <lines.tsv> <out.tsv>`, where each row of lines.tsv is
//! `id, file (16 kHz mono f32), first sample, last sample`. Prints the seconds it took.
use std::{collections::HashMap, env, error::Error, fs, time::Instant};
use tinyasr::{Models, Transcription};

fn samples(path: &str) -> Result<Vec<f32>, Box<dyn Error>> {
    Ok(fs::read(path)?.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect())
}

fn read(models: &Models, language: &str, audio: &[f32]) -> Result<String, String> {
    let mut t = Transcription::new(models, language, 4)?;
    let mut said = String::new();
    t.push(audio);
    t.finish();
    while let Some(words) = t.next() {
        for w in words {
            if !w.join && !said.is_empty() {
                said.push(' ');
            }
            said.push_str(&w.text);
        }
    }
    Ok(said.replace(['\n', '\r', '\t'], " "))
}

fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<String> = env::args().skip(1).collect();
    let [model, vad, language, lines, out] = args.as_slice() else {
        return Err("usage: tinyasr-lines <model.tzf> <silero_vad.onnx> <language> <lines.tsv> <out.tsv>".into());
    };
    let mut models = Models::load_file(model, vad)?;
    models.set_threads(4);
    let mut tracks: HashMap<String, Vec<f32>> = HashMap::new();
    let mut result = String::new();
    let mut took = 0.0;
    for row in fs::read_to_string(lines)?.lines() {
        let cells: Vec<&str> = row.split('\t').collect();
        let [id, file, from, to] = cells.as_slice() else { return Err("a row needs 4 cells".into()) };
        if !tracks.contains_key(*file) {
            tracks.insert(file.to_string(), samples(file)?);
        }
        let audio = &tracks[*file];
        let to = to.parse::<usize>()?.min(audio.len());
        let from = from.parse::<usize>()?.min(to);
        let t0 = Instant::now();
        let said = read(&models, language, &audio[from..to])?;
        took += t0.elapsed().as_secs_f32();
        result += &format!("{id}\t{said}\n");
    }
    fs::write(out, result)?;
    println!("{took:.1}");
    Ok(())
}

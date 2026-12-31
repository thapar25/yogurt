import { createServer, type ServerResponse } from 'node:http'
import { OutputRepetition, OutputTruncated, TranscribeModel } from 'transcribe-cpp'
import { hasSpeech } from './speechCheck'

/**
 * cohere-server: Cohere Transcribe 2 Nano (transcribe.cpp, through its TypeScript bindings) behind the same small
 * HTTP API as whisper-server and parakeet-server, in a utility process of its own. The model stays loaded across
 * chunks, and asr/server.ts starts, checks and relaunches it like the other two.
 *   GET /            → ok, once the model is loaded
 * Indic-Transcribe-Flex runs in one of these too (its own process, asr/index.ts).
 *   POST /inference  → file (16 kHz mono wav), language (always), max_tokens, timestamps (none: a model without word times),
 *                      speech_from (seconds of earlier audio in front, not judged by the speech detector),
 *                      script (Flex: latin, or original for each word in its own)
 *                    ← {"text": "...", "words": [{"text": "Hola", "start": 0.08, "end": 0.4}], "truncated": true when it hit max_tokens}
 * Arguments as parakeet-server takes them: -m MODEL --host H --port N [-t THREADS] [-ng] [-vm SILERO]
 * -vm: audio nobody talks in gets no words (speechCheck.ts)
 */
const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined }
const threads = Number(arg('-t') ?? 4)

const answer = (res: ServerResponse, status: number, body: unknown) => {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(body))
}

/** the speech detector, on the processor (2 ms for a second of audio); without it everything is read, as before */
async function loadVad(path: string | undefined) {
  if (!path) return undefined
  try {
    const model = await TranscribeModel.load(path, { backend: 'cpu' })
    const { sampleRate, frameSamples } = model.vadInfo
    return async (pcm: Float32Array, fromS: number) => {
      const session = model.createVadSession({ nThreads: 1 })
      try { return hasSpeech((await session.run(pcm)).probs, (frameSamples / sampleRate) * 1000, fromS) } finally { session.dispose() }
    }
  } catch (e) { process.stderr.write(`the speech detector did not load: ${e instanceof Error ? e.message : String(e)}\n`); return undefined }
}

async function main() {
  // -ng: the processor (Cohere on Windows and Linux, as Parakeet: nobody measured Vulkan); else the graphics where there are some (Metal on a Mac)
  const model = await TranscribeModel.load(arg('-m')!, { backend: process.argv.includes('-ng') ? 'cpu' : 'auto' })
  process.stderr.write(`cohere_backend_init_gpu: using ${/^MTL/.test(model.backend) ? 'Metal' : /vulkan/i.test(model.backend) ? 'Vulkan' : 'CPU'} backend\n`)
  const vad = await loadVad(arg('-vm'))
  const server = createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/') return void res.end('ok')
    if (req.method !== 'POST' || req.url !== '/inference') return answer(res, 404, { error: 'not found' })
    try {
      const parts: Buffer[] = []
      for await (const d of req) parts.push(d as Buffer)
      const form = await new Response(Buffer.concat(parts), { headers: { 'content-type': String(req.headers['content-type']) } }).formData()
      const file = form.get('file'), language = String(form.get('language') ?? '')
      if (!(file instanceof Blob) || !language) return answer(res, 400, { error: 'needs a file and a language' })
      // the wav Yogurt builds (transcribe.ts wavBytes): a 44-byte header, then 16-bit samples
      const wav = Buffer.from(await file.arrayBuffer())
      const pcm = new Float32Array((wav.length - 44) >> 1)
      for (let i = 0; i < pcm.length; i++) pcm[i] = wav.readInt16LE(44 + i * 2) / 32768
      // a detector that fails is no reason to lose words
      const speech = await vad?.(pcm, Number(form.get('speech_from')) || 0).catch(() => true) ?? true
      if (!speech) return answer(res, 200, { text: '', words: [] })
      // a session per request: its context is the token cap (a loop stops there, not at 512)
      const session = model.createSession({ nThreads: threads, nCtx: Number(form.get('max_tokens')) || 0 })
      try {
        // Flex's model file has its Latin letters switch where the punctuation switch is: transcribe.cpp 0.6.0 has none of its own for it
        const script = form.get('script')
        const r = await session.run(pcm, { language, ...(script ? { pnc: script === 'latin' ? 'off' : 'on' } : {}), timestamps: form.get('timestamps') === 'none' ? 'none' : 'word' })
        answer(res, 200, { text: r.text, words: r.words.map((w) => ({ text: w.text, start: w.t0Ms / 1000, end: w.t1Ms / 1000 })) })
      } catch (e) {
        if (e instanceof OutputTruncated || e instanceof OutputRepetition) return answer(res, 200, { text: '', words: [], truncated: true })
        throw e
      } finally { session.dispose() }
    } catch (e) { answer(res, 500, { error: e instanceof Error ? e.message : String(e) }) }
  })
  server.listen(Number(arg('--port')), arg('--host') ?? '127.0.0.1')
}

main().catch((e) => { process.stderr.write(`cohere-server could not start: ${e instanceof Error ? e.message : String(e)}\n`); process.exit(1) })

import { readdirSync, rmSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { transcriptionBusy } from '../shared/transcription'
import type { RemoveLines, RemoveLinesResult, Segment } from '../shared/types'
import type { Store } from './store'

type Track = Segment['track']

/** a line's words can start a little before its time and ring on after it */
const PAD_MS = 250
/** past any recording's end */
const END_MS = 86_400_000

export type Removal = { ids: number[]; silence: Record<Track, Array<[number, number]>> }

/**
 * What goes with a line: its words and the sound of them on its own side, never a neighbour's. The mic's copy of the
 * other side (a hidden echo line) says the same words, so it goes with them. To the end: every line from there on, and
 * all sound of both sides.
 */
export function removal(lines: Segment[], at: RemoveLines): Removal | null {
  const line = lines.find((l) => !l.hidden && l.track === at.track && l.startMs === at.startMs)
  if (!line) return null
  const echo = (l: Segment) => !!l.hidden && l.track !== line.track && Math.min(l.endMs, line.endMs) - Math.max(l.startMs, line.startMs) > (l.endMs - l.startMs) / 2
  const gone = lines.filter((l) => (at.toEnd ? l.startMs >= line.startMs : l === line || echo(l)))
  const ids = new Set(gone.map((l) => l.id))
  const kept = lines.filter((l) => !ids.has(l.id) && !l.hidden)
  const silence: Removal['silence'] = { me: [], them: [] }
  const span = (track: Track, startMs: number, endMs: number) => {
    const from = Math.max(0, startMs - PAD_MS, ...kept.filter((k) => k.track === track && k.startMs < startMs).map((k) => Math.min(k.endMs, startMs)))
    const to = Math.min(endMs + PAD_MS, ...kept.filter((k) => k.track === track && k.startMs >= endMs).map((k) => k.startMs))
    if (to > from) silence[track].push([from, to])
  }
  if (at.toEnd) for (const track of ['me', 'them'] as const) span(track, line.startMs, END_MS)
  else for (const l of gone) span(l.track, l.startMs, l.endMs)
  return { ids: [...ids], silence }
}

/** Part of a transcript gone for good: its sound first, so a failure there leaves everything as it was, then its words. */
export async function removeLines(id: string, at: RemoveLines, p: {
  store: Pick<Store, 'meeting' | 'segments' | 'notes' | 'deleteSegments'>
  dirOf: (id: string) => string
  busy: (id: string) => boolean
  settle: (id: string) => Promise<void>
  silence: (dir: string, ranges: Removal['silence']) => Promise<void>
  /** the words are gone: windows and search follow */
  removed: (id: string) => void
  /** the summary was written from words that are gone */
  rewrite: (id: string) => void
}): Promise<RemoveLinesResult> {
  const busy = () => { const m = p.store.meeting(id); return !m || m.state === 'recording' || !!m.transcriptionPending || transcriptionBusy(m.transcriptionState) || p.busy(id) }
  try {
    if (busy()) return 'busy'
    await p.settle(id)
    if (busy()) return 'busy'
    const plan = removal(p.store.segments(id, { hidden: true }), at)
    if (!plan) return 'failed'
    const dir = p.dirOf(id)
    let files: string[] = []
    try { files = readdirSync(dir) } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e }
    if (files.some((f) => /^(me|them)(\.\d+)?\.(ogg|m4a|wav)$/.test(f))) await p.silence(dir, plan.silence)
    // copies of the sound: the parts a join kept, the mic without echo, and what the voices were worked out from
    rmSync(join(dir, 'original'), { recursive: true, force: true })
    for (const f of files) if (/^(me|them)(-clean\.\w+|\.f32)(\.part|\.tmp)?$/.test(f) || f === 'voices.cache') unlinkSync(join(dir, f))
    p.store.deleteSegments(plan.ids)
    const notes = p.store.notes(id)
    p.removed(id)
    if (!notes.enhanced?.trim()) return 'removed'
    if (notes.edited) return 'removed-summary-kept'
    p.rewrite(id)
    return 'removed'
  } catch (e) {
    console.error('removing part of a transcript failed', id, e)
    return 'failed'
  }
}

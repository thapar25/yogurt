import { execFile } from 'node:child_process'
import { WHISPER_VRAM } from '../../engine/vram'

/** how long work waits for another program to let go of the graphics card before the notes are written without it */
export const CARD_WAIT_MS = 10 * 60_000
/** how often the card is looked at meanwhile */
export const CARD_CHECK_MS = 15_000

/** free: the card's memory nobody uses now; most: what the notes model may take of an empty card (engine/vram.ts) */
export type CardMemory = { free: number; most: number }

/** nvidia-smi's free memory in MiB, a line per card, as bytes on the emptiest one; undefined when it says something else */
export function nvidiaFree(out: string): number | undefined {
  const free = out.trim().split(/\r?\n/).filter((l) => /^\s*\d+\s*$/.test(l)).map(Number)
  return free.length ? Math.max(...free) * 1024 ** 2 : undefined
}

/** undefined: no NVIDIA card, or its tool can't be asked */
const askNvidia = () => new Promise<number | undefined>((resolve) => {
  execFile('nvidia-smi', ['--query-gpu=memory.free', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 5000 },
    (e, out) => resolve(e ? undefined : nvidiaFree(out)))
})

/**
 * What is free for the notes model. On Windows a process is told of the card's memory as if it were alone: 10.8 GB free
 * where another program had left 2.9 (RTX 4070 SUPER). NVIDIA's own tool counts every program, so the lower one stands.
 */
export async function cardMemory(engine: () => Promise<CardMemory | null>, nvidia = askNvidia): Promise<CardMemory | null> {
  const m = await engine()
  const free = m && await nvidia()
  return m && free !== undefined && free !== null ? { ...m, free: Math.min(m.free, Math.max(0, free - WHISPER_VRAM)) } : m
}

/**
 * Whether the notes model has to wait for the graphics card. Another program (a chat model in LM Studio or Unsloth, a
 * game) can fill the card just as a call ends, and the notes model then ran on the processor alone, for many minutes and
 * at full load. So the work waits until there is room, for CARD_WAIT_MS at most.
 *
 * full() is asked by the queue before each job and answers at once; the card itself is read in between (changed: the
 * answer may be another one now).
 */
export function createCardRoom(o: {
  /** the next job loads the notes model of this many bytes; undefined: nothing to load, or another AI writes */
  toLoad: () => number | undefined
  /** null: the engine uses no graphics card, or can't tell */
  memory: () => Promise<CardMemory | null>
  recording: () => boolean
  changed: () => void
  now?: () => number
}) {
  const now = o.now ?? Date.now
  let since: number | undefined
  let asked = -Infinity
  let read: { at: number; room: boolean } | undefined
  let reading = false
  let gaveUp = false

  const look = async (bytes: number) => {
    reading = true
    let room = true
    try {
      const m = await o.memory()
      // a model too big for the empty card is split between it and the processor anyway: nothing to wait for
      room = !m || bytes > m.most || m.free - bytes >= 0
    } catch (e) { console.warn('NOTES', 'could not read the graphics card’s free memory', e) }
    reading = false
    if (room && since !== undefined) console.info('NOTES', `the graphics card has room again after ${Math.round((now() - since) / 1000)} s`)
    if (room) since = undefined
    else if (since === undefined) { since = now(); console.info('NOTES', 'another program fills the graphics card: the notes wait for room on it') }
    read = { at: now(), room }
    o.changed()
  }

  return {
    /** readahead: only a head start, so it never runs on the processor */
    full(readahead = false): boolean {
      const bytes = o.toLoad()
      // nobody asked for a while (the waiting work was dropped): an old wait doesn't count for new work
      if (now() - asked > 2 * CARD_CHECK_MS) { since = undefined; read = undefined; gaveUp = false }
      asked = now()
      if (bytes === undefined) { since = undefined; read = undefined; gaveUp = false; return false }
      // while a meeting records, a model on the processor would slow the transcript down: the notes go on waiting
      if (since !== undefined && now() - since >= CARD_WAIT_MS && !readahead && !o.recording()) {
        if (!gaveUp) { gaveUp = true; console.info('NOTES', 'the graphics card stayed full: the notes are written without waiting longer') }
        return false
      }
      // room seen a moment ago; when it is older, the card may have filled up since
      if (read?.room && now() - read.at < 2000) return false
      if (!reading && (!read || read.room || now() - read.at >= CARD_CHECK_MS)) void look(bytes)
      return true
    },
  }
}

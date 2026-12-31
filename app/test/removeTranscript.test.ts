import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { removal, removeLines } from '../src/main/removeTranscript'
import type { Segment } from '../src/shared/types'

const line = (id: number, track: 'me' | 'them', startMs: number, endMs: number, hidden = false) => ({ id, meetingId: 'm', track, startMs, endMs, text: `line ${id}`, speaker: null, hidden }) as Segment
const lines = [line(1, 'me', 0, 900), line(2, 'them', 1000, 3000), line(3, 'me', 1100, 2900, true), line(4, 'them', 3100, 4000), line(5, 'me', 5000, 6000)]

describe('removal', () => {
  it("a line goes with its own sound and the mic's hidden copy of it, never a neighbour's", () => {
    expect(removal(lines, { track: 'them', startMs: 1000, toEnd: false })).toEqual({ ids: [2, 3], silence: { them: [[750, 3100]], me: [[900, 3150]] } })
  })
  it('to the end takes both sides, words and sound', () => {
    const r = removal(lines, { track: 'them', startMs: 3100, toEnd: true })!
    expect(r.ids).toEqual([4, 5])
    expect(r.silence.them[0][0]).toBe(3000)
    expect(r.silence.me[0][0]).toBe(2850)
    expect(r.silence.me[0][1]).toBeGreaterThan(1e7)
  })
  it('a line that is not there removes nothing', () => expect(removal(lines, { track: 'me', startMs: 7, toEnd: true })).toBeNull())
})

describe('removeLines', () => {
  const dirs: string[] = []
  afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }) })
  const setup = (o: { state?: string; edited?: boolean; silence?: () => Promise<void> } = {}) => {
    const dir = mkdtempSync(join(tmpdir(), 'yogurt-remove-')); dirs.push(dir)
    for (const f of ['me.ogg', 'them.ogg', 'me-clean.wav', 'voices.cache']) writeFileSync(join(dir, f), 'x')
    const p = {
      store: { meeting: () => ({ state: o.state ?? 'done' }), segments: () => lines, notes: () => ({ enhanced: 'Summary', edited: !!o.edited }), deleteSegments: vi.fn() } as never,
      dirOf: () => dir, busy: () => false, settle: async () => {}, silence: vi.fn(o.silence ?? (async () => {})), removed: vi.fn(), rewrite: vi.fn(),
    }
    return { p, dir, deleted: (p.store as { deleteSegments: ReturnType<typeof vi.fn> }).deleteSegments, run: () => removeLines('m', { track: 'me', startMs: 5000, toEnd: true }, p) }
  }
  it('silences the sound, deletes its copies and the words, and writes the summary again', async () => {
    const s = setup()
    expect(await s.run()).toBe('removed')
    expect(s.p.silence).toHaveBeenCalledOnce()
    expect(s.deleted).toHaveBeenCalledWith([5])
    expect(readdirSync(s.dir).sort()).toEqual(['me.ogg', 'them.ogg'])
    expect(s.p.rewrite).toHaveBeenCalledOnce()
  })
  it('deletes no words when the sound could not be silenced', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const s = setup({ silence: async () => { throw new Error('disk') } })
    expect(await s.run()).toBe('failed')
    expect(s.deleted).not.toHaveBeenCalled()
    quiet.mockRestore()
  })
  it('leaves an edited summary, and a meeting still recording', async () => {
    const s = setup({ edited: true })
    expect(await s.run()).toBe('removed-summary-kept')
    expect(s.p.rewrite).not.toHaveBeenCalled()
    expect(await setup({ state: 'recording' }).run()).toBe('busy')
  })
})

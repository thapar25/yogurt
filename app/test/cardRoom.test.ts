import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CARD_CHECK_MS, CARD_WAIT_MS, cardMemory, createCardRoom, nvidiaFree, type CardMemory } from '../src/main/notes/cardRoom'
import { createQueue } from '../src/main/notes/queue'

const GiB = 1024 ** 3

describe('the graphics card’s free memory', () => {
  it('is what NVIDIA’s tool counts when another program holds the card, less what is kept for speech', async () => {
    const engine = async () => ({ free: 9.5 * GiB, most: 10.75 * GiB })
    expect(await cardMemory(engine, async () => 2.25 * GiB)).toEqual({ free: 1 * GiB, most: 10.75 * GiB })
    expect(await cardMemory(engine, async () => 0.5 * GiB)).toMatchObject({ free: 0 })
    expect(await cardMemory(engine, async () => 11.5 * GiB)).toMatchObject({ free: 9.5 * GiB })
    // no NVIDIA card: the engine's own reading; no card at all: its tool is not asked
    expect(await cardMemory(engine, async () => undefined)).toMatchObject({ free: 9.5 * GiB })
    const asked = vi.fn(async () => 1)
    expect(await cardMemory(async () => null, asked)).toBeNull()
    expect(asked).not.toHaveBeenCalled()
  })
  it('reads its answer, the emptiest card of several, and nothing from an error', () => {
    expect(nvidiaFree('2969\r\n')).toBe(2969 * 1024 ** 2)
    expect(nvidiaFree('100\n8000\n')).toBe(8000 * 1024 ** 2)
    expect(nvidiaFree('NVIDIA-SMI has failed because it could not talk to the driver')).toBeUndefined()
    expect(nvidiaFree('[N/A]')).toBeUndefined()
  })
})

function rig(o: { free: number; most?: number; bytes?: number }) {
  const s = { free: o.free, recording: false, bytes: (o.bytes ?? 5 * GiB) as number | undefined, broken: false, noCard: false }
  const memory = vi.fn(async (): Promise<CardMemory | null> => {
    if (s.broken) throw new Error('gone')
    return s.noCard ? null : { free: s.free, most: o.most ?? 10 * GiB }
  })
  const room = createCardRoom({ toLoad: () => s.bytes, memory, recording: () => s.recording, changed: () => q.cardChanged() })
  const q = createQueue({ recording: () => s.recording, smallMac: false, backlogMs: () => 0, cardFull: (r) => room.full(r) })
  const ran: string[] = []
  const add = (kind: 'enhance' | 'chat' | 'readahead') => void q.enqueue(async () => { ran.push(kind) }, kind, 'm')
  return { s, q, ran, add, memory }
}

describe('the notes wait for room on the graphics card', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'info').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}) })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  it('start at once when there is room', async () => {
    const r = rig({ free: 8 * GiB })
    r.add('enhance')
    await vi.advanceTimersByTimeAsync(10)
    expect(r.ran).toEqual(['enhance'])
  })

  it('wait while another program fills it, and start soon after it lets go', async () => {
    const r = rig({ free: 1 * GiB })
    r.add('enhance')
    await vi.advanceTimersByTimeAsync(3 * 60_000)
    expect(r.ran).toEqual([])
    r.s.free = 8 * GiB
    await vi.advanceTimersByTimeAsync(CARD_CHECK_MS + 2000)
    expect(r.ran).toEqual(['enhance'])
    // looked at now and then, not all the time
    expect(r.memory.mock.calls.length).toBeLessThan(20)
  })

  it('are written anyway when it stays full', async () => {
    const r = rig({ free: 0 })
    r.add('enhance')
    await vi.advanceTimersByTimeAsync(CARD_WAIT_MS - 5000)
    expect(r.ran).toEqual([])
    await vi.advanceTimersByTimeAsync(10_000)
    expect(r.ran).toEqual(['enhance'])
  })

  it('never go to the processor while a meeting records, which would slow its transcript down', async () => {
    const r = rig({ free: 0 })
    r.s.recording = true
    r.add('enhance')
    await vi.advanceTimersByTimeAsync(3 * CARD_WAIT_MS)
    expect(r.ran).toEqual([])
    r.s.recording = false
    await vi.advanceTimersByTimeAsync(2000)
    expect(r.ran).toEqual(['enhance'])
  })

  it('a question does not wait, and reading ahead never gives up waiting', async () => {
    const r = rig({ free: 0 })
    r.add('readahead'); r.add('chat')
    await vi.advanceTimersByTimeAsync(2 * CARD_WAIT_MS)
    expect(r.ran).toEqual(['chat'])
  })

  it('do not wait for what waiting can’t change: no card, a card that can’t be read, a model bigger than the card, no model to load', async () => {
    for (const set of [
      (r: ReturnType<typeof rig>) => { r.s.noCard = true },
      (r: ReturnType<typeof rig>) => { r.s.broken = true },
      (r: ReturnType<typeof rig>) => { r.s.bytes = 16 * GiB },
      (r: ReturnType<typeof rig>) => { r.s.bytes = undefined },
    ]) {
      const r = rig({ free: 0 })
      set(r)
      r.add('enhance')
      await vi.advanceTimersByTimeAsync(10)
      expect(r.ran).toEqual(['enhance'])
    }
  })

  it('a later meeting gets its whole wait, not what an earlier one left', async () => {
    const r = rig({ free: 0 })
    r.add('enhance')
    await vi.advanceTimersByTimeAsync(CARD_WAIT_MS + 5000)
    expect(r.ran).toEqual(['enhance'])
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    r.add('enhance')
    await vi.advanceTimersByTimeAsync(CARD_WAIT_MS - 5000)
    expect(r.ran).toEqual(['enhance'])
  })
})

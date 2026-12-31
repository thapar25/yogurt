import { describe, expect, it } from 'vitest'
import { hasSpeech, MIN_SPEECH_MS } from '../src/main/asr/speechCheck'

const F = 32
const probs = (...parts: Array<[n: number, p: number]>) => parts.flatMap(([n, p]) => Array<number>(n).fill(p))

describe('is anyone talking', () => {
  it('silence, and a chime that gives a frame or two, are not speech', () => {
    expect(hasSpeech([], F)).toBe(false)
    expect(hasSpeech(probs([50, 0.02]), F)).toBe(false)
    expect(hasSpeech(probs([10, 0.05], [3, 0.7], [20, 0.1], [3, 0.6]), F)).toBe(false)
  })
  it('a short word is', () => {
    expect(hasSpeech(probs([10, 0.05], [MIN_SPEECH_MS / F, 0.9], [10, 0.05]), F)).toBe(true)
  })
  it('the audio put in front of a short piece does not count, only what comes after it', () => {
    const p = probs([60, 0.95], [40, 0.05])
    expect(hasSpeech(p, F)).toBe(true)
    expect(hasSpeech(p, F, (60 * F) / 1000)).toBe(false)
    expect(hasSpeech(probs([60, 0.95], [40, 0.95]), F, (60 * F) / 1000)).toBe(true)
  })
})

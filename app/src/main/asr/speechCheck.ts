/**
 * Is anyone talking in a piece of audio? Cohere and Flex write words for any sound (a chime, a notification: "Do",
 * "Kitna"), and unlike whisper-server theirs has no speech detector in front of it. Silero scores every 32 ms; speech
 * goes on for a while, where a chime gives a frame or two at most. Measured on two calls (837 lines): only one and
 * two word scraps fell under this, and one made-up phrase. At 200 ms more real "haan"s went too.
 */
export const MIN_SPEECH_MS = 128

/** a frame this likely to be speech counts: Silero's own default */
const SPEECH_PROB = 0.5

/** probs: the detector's score of each frame; fromS: where the audio to judge starts (what is in front was judged before) */
export function hasSpeech(probs: ArrayLike<number>, frameMs: number, fromS = 0): boolean {
  let ms = 0
  for (let i = Math.floor((fromS * 1000) / frameMs); i < probs.length; i++) {
    ms = probs[i] > SPEECH_PROB ? ms + frameMs : 0
    if (ms >= MIN_SPEECH_MS) return true
  }
  return false
}

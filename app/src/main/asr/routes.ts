import { languageCode } from './appleSpeech'
import { PARAKEET_LANGUAGES, parakeetCovers } from './parakeet'

export type Engine = 'cohere' | 'flex' | 'parakeet' | 'whisper'
/** readers that are always told the language, and never detect it themselves */
export type ToldEngine = 'cohere' | 'flex'
export const isTold = (e: Engine | undefined): e is ToldEngine => e === 'cohere' || e === 'flex'

const COHERE_PARAKEET: readonly Engine[] = ['cohere', 'parakeet', 'whisper']
const COHERE: readonly Engine[] = ['cohere', 'whisper']
const FLEX: readonly Engine[] = ['flex', 'whisper']
const PARAKEET: readonly Engine[] = ['parakeet', 'whisper']

/**
 * Who reads each language, best first: the first one that is there reads it. Whisper reads every language, so it ends
 * each list, and a language that is not here is whisper's alone.
 * - Cohere Transcribe 2 Nano where it covers the language: it is told the language, so it never drifts into another
 *   (Parakeet v3 can't be told, and on unclear Spanish wrote English lines).
 * - English to Cohere too: on 200 FLEURS English clips it got 6.2% of words wrong, Parakeet as Yogurt runs it 7.0%.
 * - India's languages to Indic-Transcribe-Flex: it writes them mixed with English as people say it. Any of them picked reads all of them (asr/indic.ts).
 *   Always told a language: its own detection takes Hindi for Urdu, Gujarati and others.
 * - Parakeet TDT v3 for the European languages only it covers.
 */
export const ROUTES: Readonly<Record<string, readonly Engine[]>> = {
  es: COHERE_PARAKEET, nl: COHERE_PARAKEET, de: COHERE_PARAKEET, fr: COHERE_PARAKEET, it: COHERE_PARAKEET,
  pt: COHERE_PARAKEET, pl: COHERE_PARAKEET, el: COHERE_PARAKEET, en: COHERE_PARAKEET,
  ja: COHERE, ko: COHERE, zh: COHERE, ar: COHERE, vi: COHERE,
  hi: FLEX, pa: FLEX, gu: FLEX, mr: FLEX, bn: FLEX, ta: FLEX, te: FLEX, kn: FLEX, ml: FLEX, ur: FLEX,
  bg: PARAKEET, hr: PARAKEET, cs: PARAKEET, da: PARAKEET, et: PARAKEET, fi: PARAKEET, hu: PARAKEET,
  lv: PARAKEET, lt: PARAKEET, mt: PARAKEET, ro: PARAKEET, sk: PARAKEET, sl: PARAKEET, sv: PARAKEET, ru: PARAKEET, uk: PARAKEET,
}

/** the languages Cohere reads first */
export const COHERE_LANGUAGES = Object.keys(ROUTES).filter((l) => ROUTES[l][0] === 'cohere')

/** a code ("es"), a locale ("pt-BR") or whisper's name for a language ("spanish") as its code; null when not known */
export function codeOf(language: string | null | undefined): string | null {
  const l = language?.trim().toLowerCase()
  if (!l) return null
  return languageCode(l) ?? Object.keys(PARAKEET_LANGUAGES).find((k) => PARAKEET_LANGUAGES[k] === l) ?? (/^[a-z]{2}[-_]/.test(l) ? l.slice(0, 2) : null)
}

/** Does Cohere read this language first (once it is there)? */
export const cohereFirst = (language: string | null | undefined): boolean => COHERE_LANGUAGES.includes(codeOf(language) ?? '')

/**
 * Who reads a track: the first reader in the language's row of ROUTES that is there. `why` goes in the log.
 * skip: a reader set aside for this chunk (Cohere looped on it, or failed).
 */
export function engineFor(o: {
  /** Parakeet is downloaded, checked and allowed here */ parakeet: boolean
  /** Cohere is downloaded and has not failed on this track */ cohere?: boolean
  /** Flex is there and has not failed on this track */ flex?: boolean
  /** picked or heard; none: not known yet */ language?: string | null
  /** Parakeet wrote gibberish on this track */ fellBack?: boolean
  skip?: Engine
}): { engine: Engine; why: string } {
  if (!o.language) return { engine: 'whisper', why: 'the language is not known yet' }
  const there: Record<Engine, boolean> = { cohere: !!o.cohere, flex: !!o.flex, parakeet: o.parakeet && !o.fellBack, whisper: true }
  const engine = (ROUTES[codeOf(o.language) ?? ''] ?? ['whisper']).find((e) => there[e] && e !== o.skip) ?? 'whisper'
  if (engine === 'cohere') return { engine, why: `Cohere knows ${o.language}` }
  if (engine === 'flex') return { engine, why: `Flex knows ${o.language}` }
  if (engine === 'parakeet') return { engine, why: `Parakeet knows ${o.language}` }
  if (!parakeetCovers(o.language)) return { engine, why: `Parakeet does not know ${o.language}` }
  return { engine, why: !o.parakeet ? 'Parakeet is not in use here' : 'Parakeet could not read this track' }
}

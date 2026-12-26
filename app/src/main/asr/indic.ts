/**
 * Indic-Transcribe-Flex writes what it hears in Latin letters or in the language's own script. In Latin letters it
 * keeps the words said whichever language it is told, so they say which language a chunk is in (whisper takes Punjabi
 * for Hindi). A chunk all in English goes to an English model instead, which writes it better.
 */

const words = (s: string) => new Set(s.trim().split(/\s+/))
/**
 * Each language's little words as Flex spells them in Latin letters, and the endings of the languages that build long
 * words. Words two languages share are in SHARED: they say it is an Indian language, not which. Left out: words that
 * are English too (main, to, the, use, are, me, he).
 */
const LANGUAGES: Record<string, { words: Set<string>; ends?: RegExp }> = {
  hi: { words: words(`ka ke ko mein aur hain se tha thi thay liye kiya kya kyun kyunki hoon ye yeh beech bolunga karunga jaunga taki dekho vo woh wo yah vah karne karna karta karte karti karke
    raha rahi rahe gaya gayi gaye bahut mujhe mera meri mere hum hume humko hamara hamari hamare aap aapko aapka aapke aapki aapne tum tumhara tera teri
    apna abhi phir agar lekin magar matlab kaise kaisa kahan yahan wahan jab tab theek thik accha achha yaar baat wala wali wale hoga hogi honge hota hoti hote
    zyada thoda chahiye sakta sakte sakti dekho bolo suno unko unki unka unke uske uska uski inko iska iski iske isko usko karenge jaise waise aisa aise
    tabhi lagi laga lage tak saath jata jati jate diya deta dete kisi baad pehle bataya mujhko tumko batao`) },
  pa: { words: words(`vich vichon viche wich di da de nu nun ate te si aapa aapan jehra jehri jehre jiven jivein chalda chaldi chalde taan addha inj ethe othon laggi lagda lagdi naal layi ton han kita kiti kitta unhan ohna ohnan ohde ohdi ehna ehnan eh oh sanu saanu tusi tussi tuhada tuhanu
    assi asi mainu menu tenu tainu sada sadda sade kiven kivein hunda hundi hunde gall galla kujh kuj hor vi hega haiga hegi karda kardi karde kardeyan rahe reha rihe
    jaanda janda jandi jande odon hun ithe othe kithe changa changi vadh dasso karna chahida chahidi paaji puttar ji
    ch kade kadey gallan gallaan jandiyan hundiyan kardiyan jadon jithe sakda sakde sakdi ditta ditti lokan painda paindi painde aunda aundi aunde dinda dindi dinde milda mildi milde tuhadi tuhade
    kiddan jinhan ohnu ehnu vekho vekhna dassna ajj methon tethon vaste vangu munda kudi`) },
  gu: { words: words(`chhe che ane ni nu na tema teni teno tena hata hati hatu hoi hoy rite kari karva karvama karvanu thai thay thayu aave ave mate pan pachhi pachi shu
    chu chhu chho tame ame hu maru tamaru amaru kem nathi pase sathe ema athva jo kharu saru`) },
  mr: { words: words(`aahe ahe aahet ahet aani ani madhye saathi sathi cha chi che cya chya tar pan mhanje mhanun nahit navhte nahote hote hoti hota kele keli kela tyancha tyanchi tyachi tyacha
    tyache tyanna mala tula amhi aamhi tumhi mi kay kaay kasa kashi ata aata ahes asel asa ase khup pahun kiva kinva zala zali zale jhala karun ithe tithe`) },
  bn: { words: words(`ebong ebang chhilo chilo chhe kara kore korte kare kariya theke jonno jonne tader modhye madhye tobe kintu hoy hoye hoyeche ami amar tumi tomar apni aapni apnar amra
    amader ki na ekti ekta eti eta ei shei je ta era tara notun kichu bhalo achhe ache korchi korche bolche hobe holo diye niye`) },
  ta: { words: words(`matrum migavum indha andha pala oru idhu adhu enna naan neenga nee avar avanga ungal enga engal illa illai irukku irukkum mudhal alladhu aana aanal seyya naam eppadi
    ippo appo romba nalla venum vendum sollu sari aagum periya siriya padi`), ends: /(ngal|igal|ugal|galai|galin|galukku|ukku|irku|iradhu|indradhu|indrana|thaan|aamal|pattadhu|patta|ththil|athil|adhu|aaga)$/ },
  te: { words: words(`mariyu oka leda yokka inka meeru nenu memu unna undi unnayi undhi kaadhu kaadu kadu emi enti ela chala chaala ee aa adi idi ante kuda kooda ledu vundi naku meeku manam vaallu
    cheppandi baga ippudu appudu ekkada kani`), ends: /(ulu|alu|llu|llo|amlo|unnaru|unnayi|undi|indi|andi|aayi|aaru|unna|yokka|tamu|kunna|abadi)$/ },
  kn: { words: words(`mattu athava moolaka avaru ella ide illa idu adu avu nanu naanu neevu namma nimma tamma aamele yaavude hege enu yenu beku beda kelage dodda hosa nantara eega iga ondu eradu
    alli illi maadi madi tumba swalpa gottu gottilla`), ends: /(annu|galu|galannu|alli|inda|ige|ttade|ttare|ttave|gala|uvudu|iddare|agide|aagide|aaguttade)$/ },
  ml: { words: words(`oru valare tammilulla ee aa chila enna ennu aanu anu alla illa undu und njan ningal nammal avar athu ithu ivide avide pakshe entha enthu engane venam mathi ippol appol polum
    koodi ulla nilayil`), ends: /(unnu|unna|ulla|yude|inte|ude|ikku|aanu|anam|athu|ilum|aayi|kalude|kal|kalil|ittu|umaayi|ttund|ppetta|yil)$/ },
}
const SHARED = words(`hai na nahi nahin bhi toh ek ki ne ho par kar koi kuch kal aaj ab haan sab jo log bhai pata lena dena namaste shukriya apne apni sau hazaar samay`)
/** Dravidian endings count only on words this long: shorter ones are English too often */
const LONG = 7

/** the languages told apart here, by code */
export const INDIC_LANGUAGES = Object.keys(LANGUAGES)

const latinWords = (text: string) => text.toLowerCase().match(/[a-z']+/g) ?? []
const long = (w: string) => w.length >= LONG

/** how many words of an Indian language are in a reading in Latin letters */
const indicHits = (said: string[]) => said.filter((w) => SHARED.has(w) || INDIC_LANGUAGES.some((l) => LANGUAGES[l].words.has(w)) || (long(w) && /(aa|ee|oo|dh|kk|zh|nn|lla|gal|tt|th)/.test(w) && INDIC_LANGUAGES.some((l) => LANGUAGES[l].ends?.test(w)))).length

/** Is an Indian language spoken in this reading? One such word in a long English line is a misheard one ("clear hai you'll get"), and "aur" there is "or". */
export function hasIndic(text: string): boolean {
  const said = latinWords(text).filter((w) => w !== 'aur')
  const hits = indicHits(said)
  return hits >= 3 || (hits === 2 && said.length <= 25) || (hits === 1 && said.length <= 4)
}

/** Which Indian language a reading in Latin letters is in; `fallback` (the track's last one) when its words don't say. Urdu reads as Hindi: spoken, they are too alike. */
export function indicLanguage(text: string, fallback = 'hi'): string {
  const said = latinWords(text)
  let best = fallback, most = 0
  for (const l of [fallback, ...INDIC_LANGUAGES.filter((x) => x !== fallback)]) {
    const { words: own, ends } = LANGUAGES[l] ?? { words: new Set<string>() }
    const n = said.reduce((sum, w) => sum + (SHARED.has(w) ? 0 : own.has(w) ? 1 : long(w) && ends?.test(w) ? 0.8 : 0), 0)
    if (n > most) { best = l; most = n }
  }
  return best
}

/** "didn t" → "didn't", "it s" → "it's", "you ll" → "you'll": Flex leaves the apostrophes out */
export const withApostrophes = (text: string): string => text
  .replace(/\b(ain|aren|can|couldn|didn|doesn|don|hadn|hasn|haven|isn|mustn|shouldn|wasn|weren|won|wouldn) t\b/gi, "$1't")
  .replace(/\b(it|that|there|here|what|who|where|how|he|she|let) s\b/gi, "$1's")
  .replace(/\b(i|you|we|they|he|she|it|that|there|who) (ll|ve|re|d|m)\b/gi, "$1'$2")

/** Does an English model's reading say the same as Flex's? Under half the words, it was not English: on 60 clips of Indian English 58% or more agreed, on Telugu, Malayalam, Tamil and Punjabi 50% or less. */
export function sameWords(latin: string, english: string): boolean {
  const a = latinWords(latin).map((w) => w.replaceAll("'", '')), b = latinWords(english).map((w) => w.replaceAll("'", ''))
  if (a.length < 4) return true
  let row = new Array<number>(b.length + 1).fill(0)
  for (const w of a) {
    const next = [0]
    for (let j = 0; j < b.length; j++) next.push(w === b[j] ? row[j] + 1 : Math.max(row[j + 1], next[j]))
    row = next
  }
  return row[b.length] / a.length > 0.5
}

/**
 * The languages in a reading in Latin letters: the main one, and another when a good part of the chunk is in it
 * ("main beech mein bolunga te vich hi aapa Punjabi shuru kar dange"). Each word's is given, by its little words:
 * a switch needs more than one word that only the other language has.
 */
export function spokenIn(text: string, fallback = 'hi'): { languages: string[]; of: string[] } {
  const main = indicLanguage(text, fallback)
  const said = text.trim().split(/\s+/).map(bare)
  const only = (w: string, l: string, other: string) => (!SHARED.has(w) && LANGUAGES[l]?.words.has(w) && !LANGUAGES[other]?.words.has(w) ? 1 : 0)
  let best: { languages: string[]; of: string[]; cues: number } = { languages: [main], of: said.map(() => main), cues: 0 }
  for (const other of INDIC_LANGUAGES) {
    if (other === main || !LANGUAGES[main]) continue
    const pair = [main, other]
    const cue = said.map((w) => [only(w, main, other), only(w, other, main)])
    // the likeliest language of each word, where changing language costs more than one stray word earns
    let score = [0, 0]
    const from: number[][] = []
    for (const c of cue) {
      const back = [0, 1].map((k) => (score[1 - k] - SWITCH > score[k] ? 1 - k : k))
      score = back.map((b, k) => score[b] - (b === k ? 0 : SWITCH) + c[k])
      from.push(back)
    }
    const path: number[] = []
    for (let i = said.length - 1, k = score[1] > score[0] ? 1 : 0; i >= 0; k = from[i--][k]) path[i] = k
    // a word either could have stays with the ones before it: "mera bahut saara"
    path.forEach((k, i) => { if (i && k !== path[i - 1] && !cue[i][k]) path[i] = path[i - 1] })
    const cues = [0, 1].map((k) => cue.filter((c, i) => path[i] === k && c[k]).length)
    if (cues[0] >= 2 && cues[1] >= 2 && cues[1] > best.cues) best = { languages: pair, of: path.map((k) => pair[k]), cues: cues[1] }
  }
  return { languages: best.languages, of: best.of }
}
const SWITCH = 1.5

const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '')
const native = (w: string) => /[\u0900-\u0dff]/.test(w)
/** English little words that are no Indian language's in Latin letters: Flex writes them in its script now and then ("द" for "the") */
const ENGLISH = words('the we how them they this that these those there your you will would may what when why with from for and of was were are be been it its my our his her not but because if')
/** English words this many or fewer between two stretches in one Indian language stay inside one pair of brackets */
const JOIN = 4

/** the consonants of India's scripts in the order Unicode has them in every one of them (from ka, 0x15 into the block) */
const CONSONANTS = 'kkggnccjjnttddnttddnnppbbmyrrlllvsssh'
/** a word's consonants, roughly, the same from either script: "transcription", "vich" and "ਵਿੱਚ" */
function skeleton(w: string): string {
  let out = ''
  for (const ch of bare(w).normalize('NFD')) {
    const c = ch.codePointAt(0)!
    if (c < 0x0900 || c > 0x0dff) { out += ch; continue }
    const at = (c - 0x0900) % 0x80
    if (at >= 0x15 && at <= 0x39) out += `${CONSONANTS[at - 0x15]}a`
    else if (at === 0x02 || at === 0x70) out += 'n'
  }
  return out.replace(/sh/g, 's').replace(/ch+/g, 'C').replace(/c/g, 'k').replace(/C/g, 'c').replace(/ph|f/g, 'p').replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k').replace(/x/g, 'ks')
    .replace(/([a-gi-z])h/g, (m, a: string) => (/[aeiou]/.test(a) ? m : a)).replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1')
}
function alike(a: string, b: string): number {
  if (!a && !b) return 0.6
  let row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)))
    row = next
  }
  return 1 - row[b.length] / Math.max(a.length, b.length)
}

/** which word of the reading in Latin letters each word of the original goes with (-1: before them all) */
function lineUp(latin: string[], original: string[]): number[] {
  const x = latin.map(skeleton), y = original.map(skeleton)
  const worth = (i: number, j: number) => (bare(latin[i]) === bare(original[j]) ? 1 : alike(x[i], y[j]) - 0.4)
  const s = Array.from({ length: x.length + 1 }, () => new Float64Array(y.length + 1))
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) s[i][j] = Math.max(s[i + 1][j], s[i][j + 1], s[i + 1][j + 1] + worth(i, j))
  const at: number[] = []
  let last = -1
  for (let i = 0, j = 0; j < y.length;) {
    if (i < x.length && worth(i, j) > 0 && s[i][j] === s[i + 1][j + 1] + worth(i, j)) { at[j++] = last = i++; continue }
    if (i < x.length && s[i][j] === s[i + 1][j]) i++
    else at[j++] = last
  }
  return at
}

/** a stretch of English this long, in words, can be told from a stray one, and lined up with the English model's reading */
const STRETCH = 4
/**
 * A stretch of English as the English model heard it, which knows more names and new words and writes punctuation:
 * only where the two mostly agree. On Indian speech that model makes up English ("Africa ka jo big five hai" came out
 * as "Africa is a big five"), so nothing that is not already English here is taken from it.
 */
function inEnglish(said: string[], english: string[]): string[] {
  if (said.length < STRETCH || !english.length || indicHits(said.map(bare).filter((w) => w !== 'aur')) > said.length * 0.1) return said
  const at = lineUp(said, english)
  const same = english.map((w, j) => at[j] >= 0 && bare(w) === bare(said[at[j]]))
  const first = same.indexOf(true), last = same.lastIndexOf(true)
  if (first < 0 || same.filter(Boolean).length < said.length * 0.6) return said
  // out to the stretch's own ends: a word the two heard differently there is taken too when it sounds alike
  const near = (j: number, i: number) => j >= 0 && j < english.length && i >= 0 && i < said.length && alike(skeleton(english[j]), skeleton(said[i])) >= 0.5
  let from = first, to = last, i = at[first], k = at[last]
  while (near(from - 1, i - 1)) { from--; i-- }
  while (near(to + 1, k + 1)) { to++; k++ }
  return [...said.slice(0, i), ...english.slice(from, to + 1), ...said.slice(k + 1)]
}

/**
 * The reading in Latin letters, each stretch in an Indian language followed by its original in brackets:
 * "the build is green aur hum kal release karenge (और हम कल release करेंगे) if it stays so". `originals` has a reading in
 * its own script for each language of spokenIn. English words come from the original, which spells them better,
 * and longer stretches of English from `english`, an English model's reading of the same audio.
 */
export function withOriginal(latin: string, originals: Record<string, string>, spoken: { languages: string[]; of: string[] }, english = ''): string {
  const heard = english.trim().split(/\s+/).filter(Boolean)
  const a = latin.trim().split(/\s+/).filter(Boolean)
  const read = Object.fromEntries(Object.entries(originals).map(([l, text]) => {
    const b = text.trim().split(/\s+/).filter(Boolean)
    return [l, { b, at: lineUp(a, b) }]
  }))
  /** the original's words that go with the latin words from..to */
  const between = (l: string, from: number, to: number) => (read[l] ? read[l].b.filter((_, j) => { const i = Math.max(0, read[l].at[j]); return i >= from && i <= to }) : [])
  const lang = a.map((_, i) => spoken.of[i] ?? spoken.languages[0])
  // the first word lined up with it is its own; the ones after it had no word to go with
  const isNative = a.map((w, i) => !ENGLISH.has(bare(w)) && native(between(lang[i], i, i)[0] ?? ''))
  const out: string[] = []
  /** the stretch of English being gathered */
  let plain: string[] = []
  const flush = () => { out.push(...inEnglish(plain, heard)); plain = [] }
  for (let i = 0; i < a.length;) {
    if (!isNative[i]) {
      const own = between(lang[i], i, i)
      plain.push(own.length === 1 && !native(own[0]) && alike(skeleton(own[0]), skeleton(a[i])) >= 0.5 ? own[0] : a[i])
      i++
      continue
    }
    let end = i
    for (let k = i + 1; k < a.length && lang[k] === lang[i] && k - end <= JOIN + 1; k++) if (isNative[k]) end = k
    // words with nothing lined up to them (a word the original leaves out) belong to the stretch before a change of language
    if (end + 1 < a.length && lang[end + 1] === lang[i] && !between(lang[i], end + 1, end + 1).length) while (end + 1 < a.length && lang[end + 1] === lang[i] && !between(lang[i], end + 1, end + 1).length) end++
    const said = a.slice(i, end + 1)
    // not for an English word or two that Flex wrote in another script ("Bट" for "but"): they go with the English around them
    if ((said.length > 3 && !!LANGUAGES[lang[i]]?.ends) || indicHits(said.map(bare)) > 0) {
      flush()
      out.push(...said, `(${between(lang[i], i, end).join(' ')})`)
    } else plain.push(...said)
    i = end + 1
  }
  flush()
  return out.join(' ')
}

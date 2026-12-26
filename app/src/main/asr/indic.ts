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
  hi: { words: words(`ka ke ko mein aur hain se tha thi thay liye kiya kya kyun kyunki hoon hun ye yeh vo woh wo yah vah karne karna karta karte karti karke
    raha rahi rahe gaya gayi gaye bahut mujhe mera meri mere hum hume humko hamara hamari hamare aap aapko aapka aapke aapki aapne tum tumhara tera teri
    apna abhi phir agar lekin magar matlab kaise kaisa kahan yahan wahan jab tab theek thik accha achha yaar baat wala wali wale hoga hogi honge hota hoti hote
    zyada thoda chahiye sakta sakte sakti dekho bolo suno unko unki unka unke uske uska uski inko iska iski iske isko usko karunga karenge jaise waise aisa aise
    tabhi lagi laga lage tak saath jata jati jate diya deta dete kisi baad pehle bataya mujhko tumko batao`) },
  pa: { words: words(`vich vichon wich di da de nu nun ate si naal layi ton han kita kiti kitta unhan ohna ohnan ohde ohdi ehna ehnan eh oh sanu saanu tusi tussi tuhada tuhanu
    assi asi mainu menu tenu tainu mera sada sadda sade kiven kivein hunda hundi hunde gall galla kujh kuj hor vi hega haiga hegi karda kardi karde kardeyan rahe reha rihe
    jaanda janda jandi jande odon hun ithe othe kithe changa changi vadh dasso karna chahida paaji puttar ji`) },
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
const SHARED = words(`hai nahi nahin bhi toh ek ki ne ho par kar koi kuch kal aaj ab haan sab jo log bhai pata lena dena namaste shukriya apne apni sau hazaar samay`)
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
    const n = said.reduce((sum, w) => sum + (own.has(w) ? 1 : long(w) && ends?.test(w) ? 0.8 : 0), 0)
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

const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const native = (w: string) => /\p{L}/u.test(w.replace(/\p{Script=Latin}/gu, ''))
/** English words this many or fewer between two Indian stretches stay inside one pair of brackets */
const JOIN = 4

/**
 * The reading in Latin letters, each stretch in an Indian language followed by its original in brackets:
 * "we can switch aur Hindi mein bolenge (और हिंदी में बोलेंगे) any time". The English words both readings share line them up.
 */
export function withOriginal(latin: string, original: string, language = 'hi'): string {
  const a = latin.trim().split(/\s+/).filter(Boolean), b = original.trim().split(/\s+/).filter(Boolean)
  if (!a.length || !b.some(native)) return latin.trim()
  // the longest run of words in both, in order
  const x = a.map(bare), y = b.map(bare)
  const len = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i][j] = x[i] && x[i] === y[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1])
  /** stretches: the same in both, or not */
  const parts: Array<{ same: boolean; a: string[]; b: string[] }> = []
  const add = (same: boolean, p?: string, q?: string) => {
    let last = parts.at(-1)
    if (!last || last.same !== same) parts.push(last = { same, a: [], b: [] })
    if (p !== undefined) last.a.push(p)
    if (q !== undefined) last.b.push(q)
  }
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && x[i] && x[i] === y[j]) add(true, a[i++], b[j++])
    else if (j >= b.length || (i < a.length && len[i + 1][j] >= len[i][j + 1])) add(false, a[i++])
    else add(false, undefined, b[j++])
  }
  // a stretch gets its original when that is in another script, and is not an English word or two Flex wrote that way ("Bट" for "but")
  const indic = (p: { same: boolean; a: string[]; b: string[] }) => !p.same && p.b.some(native) && ((p.a.length > 3 && !!LANGUAGES[language]?.ends) || indicHits(p.a.map(bare)) > 0)
  const out: string[] = []
  for (let i = 0; i < parts.length; i++) {
    if (!indic(parts[i])) { out.push(...parts[i].a); continue }
    let end = i
    for (let k = i + 1, between = 0; k < parts.length; k++) {
      if (indic(parts[k])) { end = k; between = 0; continue }
      if ((between += parts[k].a.length) > JOIN) break
    }
    const run = parts.slice(i, end + 1)
    out.push(...run.flatMap((p) => p.a), `(${run.flatMap((p) => p.b).join(' ')})`)
    i = end
  }
  return out.join(' ')
}

import { describe, expect, it } from 'vitest'
import { hasIndic, indicLanguage, sameWords, spokenIn, withApostrophes, withOriginal } from '../src/main/asr/indic'

const inHindi = (latin: string, original: string) => withOriginal(latin, { hi: original }, spokenIn(latin))

describe("India's languages in Latin letters", () => {
  it('tells a chunk with one in it from one all in English', () => {
    expect(hasIndic('Theek hai')).toBe(true)
    expect(hasIndic('the build is green aur hum kal subah release kar denge')).toBe(true)
    expect(hasIndic('So core competency is not just a product aur a service')).toBe(false)
    expect(hasIndic('Okay bring that clear hai you ll get integral A to B')).toBe(false)
  })
  it('says which one by its little words, and keeps the last one when they do not say', () => {
    expect(indicLanguage('member aksar shailee di ek khaas ate sanketik varton rahin')).toBe('pa')
    expect(indicLanguage('ye log power mein hain to inko lagta hai')).toBe('hi')
    expect(indicLanguage('Tibet na updeshon par aadharit chhe parantu teno')).toBe('gu')
    expect(indicLanguage('Indha vidhigal matrum migavum')).toBe('ta')
    expect(indicLanguage('okay sure', 'pa')).toBe('pa')
  })
  it('knows when an English model read something else altogether', () => {
    expect(sameWords("we didn't ship it last week", 'We didn’t ship it last week.')).toBe(true)
    expect(sameWords('purushula sthanamlo satellite pampinchadam jarigindi', 'Push the stand low satellite pumping.')).toBe(false)
  })
  it('puts the original in brackets after its own stretch, not after the English around it', () => {
    expect(inHindi('the build is green since this morning aur hum kal subah release kar denge and then we write the changelog together', 'the build is green since this morning और हम कल सुबह release कर देंगे and then we write the changelog together'))
      .toBe('the build is green since this morning aur hum kal subah release kar denge (और हम कल सुबह release कर देंगे) and then we write the changelog together')
  })
  it('takes each half of a chunk from its own language when it changes from Hindi to Punjabi', () => {
    const latin = 'Works in aur office main abhi yahan rukunga aur phir jaunga te ghar vich hi aapa kamm shuru kar dange'
    const spoken = spokenIn(latin)
    expect([...spoken.languages].sort()).toEqual(['hi', 'pa'])
    expect(withOriginal(latin, { hi: 'Works in our office मैं अभी यहाँ रुकूँगा और फिर जाऊँगा तो घर में ही हम काम शुरू कर देंगे', pa: 'Works in our office ਮੈਂ ਹੁਣ ਇੱਥੇ ਰੁਕਾਂਗਾ ਅਤੇ ਫਿਰ ਜਾਵਾਂਗਾ ਤੇ ਘਰ ਵਿੱਚ ਹੀ ਆਪਾਂ ਕੰਮ ਸ਼ੁਰੂ ਕਰ ਦਾਂਗੇ' }, spoken))
      .toBe('Works in our office main abhi yahan rukunga aur phir jaunga (मैं अभी यहाँ रुकूँगा और फिर जाऊँगा) te ghar vich hi aapa kamm shuru kar dange (ਤੇ ਘਰ ਵਿੱਚ ਹੀ ਆਪਾਂ ਕੰਮ ਸ਼ੁਰੂ ਕਰ ਦਾਂਗੇ)')
  })
  it('leaves a run of English out of the brackets though Flex wrote some of it in another script', () => {
    expect(inHindi('wo aapke haath mein hai we may all get the same thing how we use them is up to you', 'वो आपके हाथ में है वी मे all get द same thing हाउ वी use them is up to you'))
      .toBe('wo aapke haath mein hai (वो आपके हाथ में है) we may all get the same thing how we use them is up to you')
  })
  it("takes a stretch of English from the English model, and nothing where it made English out of Hindi", () => {
    const latin = 'This is how well the gold switching works in aur patterns abhi main Hindi bolunga aur phir dekhenge'
    const hi = 'This is how well the gold switching works in our patterns अभी मैं Hindi बोलूँगा और फिर देखेंगे'
    expect(withOriginal(latin, { hi }, spokenIn(latin), 'This is how well the code switching works in our, uh, patterns.'))
      .toBe('This is how well the code switching works in our, uh, patterns. abhi main Hindi bolunga aur phir dekhenge (अभी मैं Hindi बोलूँगा और फिर देखेंगे)')
    const africa = 'I find it fascinating that Africa ka jo big five hai typically like India has all of them'
    expect(withOriginal(africa, { hi: 'I find it fascinating that Africa का जो big five है typically like India has all of them' }, spokenIn(africa), 'I find it fascinating that Africa is a big five typically. Like, India has all of them.'))
      .toBe('I find it fascinating that Africa ka jo big five hai (का जो big five है) typically. Like, India has all of them.')
  })
  it('knows a short sentence in Punjabi after a few words of Hindi', () => {
    const latin = 'mera bahut saara kaam is done in English and then I switch te kade kade office ch vi eh gallan hundiyan ne'
    const { languages, of } = spokenIn(latin)
    expect([...languages].sort()).toEqual(['hi', 'pa'])
    expect([of[0], of.at(-1)]).toEqual(['hi', 'pa'])
  })
  it('gives no brackets to English that Flex wrote in another script, or to a line all in Latin letters', () => {
    expect(inHindi('But when we cook it', 'Bट when we cook it')).toBe('But when we cook it')
    expect(inHindi('there will be some differences', 'there विल बी some differences')).toBe('there will be some differences')
    expect(inHindi('all in English', 'all in English')).toBe('all in English')
  })
  it('puts apostrophes back', () => {
    expect(withApostrophes('it s fine, you ll see, we don t')).toBe("it's fine, you'll see, we don't")
  })
})

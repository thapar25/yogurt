import { describe, expect, it } from 'vitest'
import { hasIndic, indicLanguage, sameWords, withApostrophes, withOriginal } from '../src/main/asr/indic'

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
    expect(withOriginal('the build is green since this morning aur hum kal subah release kar denge and then we write the changelog together', 'the build is green since this morning और हम कल सुबह release कर देंगे and then we write the changelog together'))
      .toBe('the build is green since this morning aur hum kal subah release kar denge (और हम कल सुबह release कर देंगे) and then we write the changelog together')
  })
  it('gives no brackets to English that Flex wrote in another script, or to a line all in Latin letters', () => {
    expect(withOriginal('But when we cook it', 'Bट when we cook it')).toBe('But when we cook it')
    expect(withOriginal('there will be some differences', 'there विल बी some differences')).toBe('there will be some differences')
    expect(withOriginal('all in English', 'all in English')).toBe('all in English')
  })
  it('puts apostrophes back', () => {
    expect(withApostrophes('it s fine, you ll see, we don t')).toBe("it's fine, you'll see, we don't")
  })
})

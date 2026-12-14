import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import i18next from './setup'
import { say, splitTags, type SayKey } from './say'

// A sample namespace of the tests' own, so the real resources stay clean.
beforeAll(() => {
  i18next.addResourceBundle('en', 'sample', {
    saved: 'Details of <name/> saved',
    freeRun_one: '<range/> · {{count}}U free',
    freeRun_other: '<range/> · {{count}}U free',
    cables_one: '{{count}} cable',
    cables_other: '{{count}} cables',
    both: '<name/> in <rack/>',
    records_one: '{{count, grouped}} record',
    records_other: '{{count, grouped}} records',
  })
  i18next.addResourceBundle('he', 'sample', {
    saved: 'הפרטים של <name/> נשמרו',
    freeRun_one: '<range/> · {{count}}U פנויה',
    freeRun_other: '<range/> · {{count}}U פנויות',
    cables_one: 'כבל אחד',
    cables_two: '{{count}} כבלים',
    cables_other: '{{count}} כבלים',
    both: '<name/> בארון <rack/>',
    records_one: 'רשומה אחת',
    records_other: '{{count, grouped}} רשומות',
  })
})
afterEach(() => i18next.changeLanguage('en'))

const k = (key: string) => key as SayKey

describe('say: a sentence as pieces, names and codes kept apart (D62 rule 2)', () => {
  it('a name stays a name piece, in English and in Hebrew', () => {
    expect(say(k('sample:saved'), {}, { name: { name: 'EDGE-17' } })).toEqual([
      { text: 'Details of ' },
      { name: 'EDGE-17' },
      { text: ' saved' },
    ])
    i18next.changeLanguage('he')
    expect(
      say(k('sample:saved'), {}, { name: { name: 'שרת-קבצים-01' } }),
    ).toEqual([
      { text: 'הפרטים של ' },
      { name: 'שרת-קבצים-01' },
      { text: ' נשמרו' },
    ])
  })

  it('a code stays a code piece, with the count around it', () => {
    expect(
      say(k('sample:freeRun'), { count: 3 }, { range: { code: 'U9–11' } }),
    ).toEqual([{ code: 'U9–11' }, { text: ' · 3U free' }])
    i18next.changeLanguage('he')
    expect(
      say(k('sample:freeRun'), { count: 3 }, { range: { code: 'U9–11' } }),
    ).toEqual([{ code: 'U9–11' }, { text: ' · 3U פנויות' }])
  })

  it('Hebrew plurals: 1 one, 2 two, 5 other', () => {
    i18next.changeLanguage('he')
    expect(say(k('sample:cables'), { count: 1 })).toEqual([{ text: 'כבל אחד' }])
    expect(say(k('sample:cables'), { count: 2 })).toEqual([{ text: '2 כבלים' }])
    expect(say(k('sample:cables'), { count: 5 })).toEqual([{ text: '5 כבלים' }])
  })

  it('a number is written plain, as English writes it today (revision 1234)', () => {
    expect(say(k('sample:cables'), { count: 1234 })).toEqual([
      { text: '1234 cables' },
    ])
    i18next.changeLanguage('he')
    expect(say(k('sample:cables'), { count: 1234 })).toEqual([
      { text: '1234 כבלים' },
    ])
  })

  it('grouped only where asked ({{count, grouped}}), as Inventory does today', () => {
    expect(say(k('sample:records'), { count: 1234 })).toEqual([
      { text: '1,234 records' },
    ])
    i18next.changeLanguage('he')
    expect(say(k('sample:records'), { count: 1234 })).toEqual([
      { text: '1,234 רשומות' },
    ])
  })

  it('two parts in one sentence, in their own order per language', () => {
    const parts = { name: { name: 'EDGE-17' }, rack: { name: 'ארון 03' } }
    i18next.changeLanguage('he')
    expect(say(k('sample:both'), {}, parts)).toEqual([
      { name: 'EDGE-17' },
      { text: ' בארון ' },
      { name: 'ארון 03' },
    ])
  })

  it('a real key of the glossary reads in each language', () => {
    expect(say('common:save')).toEqual([{ text: 'Save' }])
    i18next.changeLanguage('he')
    expect(say('common:save')).toEqual([{ text: 'שמירה' }])
    expect(say('settings:kept')).toEqual([{ text: 'נשמר בדפדפן הזה.' }])
    // @ts-expect-error a typo in a key does not build
    expect(say('common:sav')).toEqual([{ text: 'sav' }])
  })
})

describe('splitTags', () => {
  it('leaves a tag with no part as its text, so a missing part is seen', () => {
    expect(splitTags('a <x/> b', {})).toEqual([{ text: 'a <x/> b' }])
  })
  it('no empty text pieces at the ends', () => {
    expect(splitTags('<name/>', { name: { name: 'N' } })).toEqual([
      { name: 'N' },
    ])
  })
})

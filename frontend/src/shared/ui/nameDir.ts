const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/u
const LTR = /[A-Za-zÀ-ɏͰ-֏]/u

const HEBREW = /[\u0590-\u05FF\uFB1D-\uFB4F]/u
const LATIN = /[A-Za-z\u00C0-\u024F]/u

/**
 * The language a name is read in (S6, D62), from its first letter: Hebrew
 * letters `he`, Latin letters `en`; a name with no letters, or with another
 * script first, has none of its own (undefined: it takes the page's).
 */
export function nameLang(text: string): 'he' | 'en' | undefined {
  for (const ch of text) {
    if (HEBREW.test(ch)) return 'he'
    if (LATIN.test(ch)) return 'en'
    if (RTL.test(ch) || LTR.test(ch)) return undefined
  }
  return undefined
}

/**
 * The direction a name reads in, from its first letter (what `dir="auto"`
 * does), for text that cannot carry `dir="auto"` itself (a pseudo-element's
 * content): an element that cuts the name with an ellipsis must have the
 * name's own direction, or it loses its start instead of its end.
 */
export function nameDir(text: string): 'rtl' | 'ltr' {
  for (const ch of text) {
    if (RTL.test(ch)) return 'rtl'
    if (LTR.test(ch)) return 'ltr'
  }
  return 'ltr'
}

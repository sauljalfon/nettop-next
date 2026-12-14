// The one i18next instance (D62 rule 1): the resources are imported (no
// backend, no detector), the language comes from the store, English is the
// fallback. main.tsx imports it before anything renders, `say` and the `Say`
// component import it, and Vitest loads it first in every test file
// (vite.config.ts), so a pure module calling `say` or `i18next.t` at render
// always has its words.

import i18next, { type FormatterModule } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { formatCount } from './format'
import { readLanguage } from './language'
import { enResources, heResources } from './resources'

/**
 * A number in a sentence is written plain ("revision 1234"), as English writes
 * it today; it is grouped only where a sentence asks, `{{count, grouped}}`
 * ("1,234 records"), as Inventory does today (rule 3). Other values stay as
 * they are; dates are written by `formatDate` before they reach a sentence.
 */
const numbers: FormatterModule = {
  type: 'formatter',
  init: () => {},
  add: () => {},
  addCached: () => {},
  format: (value, format, lng) =>
    format === 'grouped' && typeof value === 'number'
      ? formatCount(value, lng === 'he' ? 'he' : 'en')
      : value,
}

if (!i18next.isInitialized)
  void i18next
    .use(initReactI18next)
    .use(numbers)
    .init({
      resources: { en: enResources, he: heResources },
      // English outside a browser (the unit tests in Node, where touching
      // localStorage only warns).
      lng: typeof document === 'undefined' ? 'en' : readLanguage(),
      fallbackLng: 'en',
      supportedLngs: ['en', 'he'],
      ns: Object.keys(enResources),
      defaultNS: 'common',
      returnNull: false,
      initAsync: false, // the resources are here: ready before the first render
      interpolation: { escapeValue: false }, // React escapes
      react: { bindI18n: 'languageChanged', useSuspense: false },
    })

export default i18next

// The Settings panel's words in English and Hebrew (D62). Theme, Light, Dark,
// Auto, Language, Pairs and Pigtails are the glossary's (`common`).

import type { HebrewOf } from '../../shared/i18n/types'

export const en = {
  themeHint: 'Auto follows the system.',
  languageHint:
    'In עברית the whole app reads right to left; hardware stays as it is built.',
  hdfs: 'HDFs and panels',
  hdfsHint:
    "A face's own Pairs | Pigtails switch changes that face only, until you reload.",
  kept: 'Kept in this browser.',
} as const

export const he = {
  themeHint: 'אוטומטית לפי הגדרות המערכת.',
  languageHint: 'בעברית כל האפליקציה מימין לשמאל; החומרה נשארת כפי שהיא בנויה.',
  hdfs: 'HDF ופאנלים',
  hdfsHint:
    'הבחירה זוגות | פיגטיילים שעל חזית משנה רק אותה, עד לטעינה מחדש של הדף.',
  kept: 'נשמר בדפדפן הזה.',
} satisfies HebrewOf<typeof en>

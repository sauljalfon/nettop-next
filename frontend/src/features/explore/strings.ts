// This folder's words in English and Hebrew (D62): one namespace per folder,
// registered in shared/i18n/resources.ts. Empty until the folder's sweep.

import type { HebrewOf } from '../../shared/i18n/types'

export const en = {} as const

export const he = {} satisfies HebrewOf<typeof en>

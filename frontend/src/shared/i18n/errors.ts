// Namespace `errors`: the server's refusals by code (D62 rule 15). Empty until
// Task 6 gives the refusals their codes.

import type { HebrewOf } from './types'

export const en = {} as const

export const he = {} satisfies HebrewOf<typeof en>

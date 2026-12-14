// Typed keys (D62 rule 1): `t('settings:kept')` is checked against the English
// resources, so an unknown key does not build.

import 'i18next'
import type { enResources } from './resources'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: typeof enResources
  }
}

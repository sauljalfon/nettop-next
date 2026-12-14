// The shape a folder's Hebrew strings must have (D62 rule 1): every key of the
// English object, so a missing Hebrew key does not build. A plural key's
// English `_one`/`_other` stay required in Hebrew, and Hebrew may add `_two`
// beside each `_other` (Intl.PluralRules: one, two, other).

type TwoOf<K> = K extends `${infer Base}_other` ? `${Base}_two` : never

export type HebrewOf<E> = {
  [K in keyof E]: E[K] extends string ? string : HebrewOf<E[K]>
} & { [K in keyof E as TwoOf<K>]?: string }

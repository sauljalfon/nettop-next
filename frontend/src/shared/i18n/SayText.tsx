import type { ReactElement } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import Name from '../ui/Name'
import type { Parts, SayKey, SayValues } from './say'
import i18next from './setup'

/**
 * A sentence with its names and codes (D62 rule 2), drawn through react-i18next's
 * <Trans>, so it redraws when the language changes: each `<name/>`-style tag is
 * its part, a name as a `Name` (<bdi dir="auto">), a code as a left-to-right
 * <bdi>. `say` gives the same sentence as pieces for pure modules.
 */
export default function Say({
  k,
  values,
  parts = {},
}: {
  k: SayKey
  values?: SayValues
  parts?: Parts
}) {
  const { t } = useTranslation(undefined, { i18n: i18next })
  const components: Record<string, ReactElement> = {}
  for (const [tag, part] of Object.entries(parts))
    components[tag] =
      'name' in part ? (
        <Name text={part.name} />
      ) : (
        <bdi dir="ltr" className="code">
          {part.code}
        </bdi>
      )
  return (
    <Trans
      t={t}
      i18nKey={k as never}
      values={values}
      count={typeof values?.count === 'number' ? values.count : undefined}
      components={components}
    />
  )
}

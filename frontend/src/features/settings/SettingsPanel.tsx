import { useId, useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  chooseLanguage,
  useLanguage,
  type Language,
} from '../../shared/i18n/language'
import {
  chooseTheme,
  useThemeChoice,
  type ThemeChoice,
} from '../../shared/themeMode'
import {
  setDefaultNumbering,
  useDefaultNumbering,
  type HdfNumbering,
} from '../physical/hdfNumbering'
import './settings.css'

// A choice: its value, its words and, for a language, its own `lang`.
type Choice<T> = readonly [T, string, string?]

// Each language is written in itself, whatever the page's language (D62).
const LANGUAGES: readonly Choice<Language>[] = [
  ['en', 'English', 'en'],
  ['he', 'עברית', 'he'],
]

/** One setting: its label, and a radio group of segments with arrow-key movement. */
function Row<T extends string>({
  label,
  hint,
  choices,
  value,
  onChoose,
}: {
  label: string
  hint?: string
  choices: readonly Choice<T>[]
  value: T
  onChoose: (v: T) => void
}) {
  const id = useId()
  const group = useRef<HTMLDivElement>(null)
  const move = (event: KeyboardEvent, from: number) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (!step) return
    event.preventDefault()
    const to = (from + step + choices.length) % choices.length
    onChoose(choices[to]![0])
    group.current?.querySelectorAll<HTMLElement>('[role=radio]')[to]?.focus()
  }
  return (
    <div className="settings-row">
      <span className="settings-label" id={id}>
        {label}
      </span>
      <div ref={group} className="seg" role="radiogroup" aria-labelledby={id}>
        {choices.map(([v, text, lang], i) => (
          <button
            key={v}
            lang={lang}
            type="button"
            role="radio"
            aria-checked={value === v}
            tabIndex={value === v ? 0 : -1}
            onClick={() => onChoose(v)}
            onKeyDown={(e) => move(e, i)}
          >
            {text}
          </button>
        ))}
      </div>
      {hint && <p className="settings-hint">{hint}</p>}
    </div>
  )
}

/** The Settings panel: the choices kept in this browser. */
export default function SettingsPanel() {
  const { t } = useTranslation(['settings', 'common'])
  const theme = useThemeChoice()
  const language = useLanguage()
  const numbering = useDefaultNumbering()
  const themes: readonly Choice<ThemeChoice>[] = [
    ['light', t('common:light')],
    ['dark', t('common:dark')],
    ['auto', t('common:auto')],
  ]
  const numberings: readonly Choice<HdfNumbering>[] = [
    ['pairs', t('common:pairs')],
    ['pigtails', t('common:pigtails')],
  ]
  return (
    <div className="settings">
      <Row
        label={t('common:theme')}
        hint={t('themeHint')}
        choices={themes}
        value={theme}
        onChoose={chooseTheme}
      />
      <Row
        label={t('common:language')}
        hint={t('languageHint')}
        choices={LANGUAGES}
        value={language}
        onChoose={chooseLanguage}
      />
      <Row
        label={t('hdfs')}
        hint={t('hdfsHint')}
        choices={numberings}
        value={numbering}
        onChoose={setDefaultNumbering}
      />
      <p className="settings-note">{t('kept')}</p>
    </div>
  )
}

import { useId, useRef, type KeyboardEvent } from 'react'
import { useThemeChoice, type ThemeChoice } from '../../shared/themeMode'
import {
  useDefaultNumbering,
  type HdfNumbering,
} from '../physical/hdfNumbering'
import { chooseSetting } from '../account/accountSettings'
import { useSession } from '../account/session'
import { en as accountWords } from '../account/strings'
import './settings.css'

const THEMES: readonly [ThemeChoice, string][] = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['auto', 'Auto'],
]

const NUMBERINGS: readonly [HdfNumbering, string][] = [
  ['pairs', 'Pairs'],
  ['pigtails', 'Pigtails'],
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
  choices: readonly [T, string][]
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
        {choices.map(([v, text], i) => (
          <button
            key={v}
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

/**
 * The Settings panel: the account's choices (M7), applied at once and saved to
 * the account; a failed save puts the choice back. A guest's stay in this
 * browser. The account keeps the
 * language too; its row comes with part 8.
 */
export default function SettingsPanel() {
  const theme = useThemeChoice()
  const numbering = useDefaultNumbering()
  const guest = useSession().state === 'guest'
  return (
    <div className="settings">
      <Row
        label="Theme"
        hint="Auto follows the system."
        choices={THEMES}
        value={theme}
        onChoose={(v) => void chooseSetting('theme', v)}
      />
      <Row
        label="HDFs and panels"
        hint="A face's own Pairs | Pigtails switch changes that face only, until you reload."
        choices={NUMBERINGS}
        value={numbering}
        onChoose={(v) => void chooseSetting('numbering', v)}
      />
      <p className="settings-note">
        {guest ? accountWords.guest.settingsNote : accountWords.settings.note}
      </p>
    </div>
  )
}

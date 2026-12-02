import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  applyTheme,
  currentTheme,
  followSystem,
  storeTheme,
  type Theme,
} from '../../shared/themeMode'
import './frame.css'

/**
 * Light | Dark in the header. Until a choice is made the page follows the
 * system; a click stores the choice in this browser and applies it. The
 * system's own changes are followed while nothing is stored.
 */
export default function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>(currentTheme)
  // Until a choice is stored, the system's changes apply and the pressed button follows.
  useEffect(() => followSystem(setTheme), [])
  const choose = (next: Theme) => {
    storeTheme(next)
    applyTheme(next)
    setTheme(next)
  }
  return (
    <div
      className="seg theme-switch"
      role="group"
      aria-label="Theme"
      title="Follows the system until you choose; the choice is remembered in this browser."
    >
      <button
        type="button"
        aria-pressed={theme === 'light'}
        onClick={() => choose('light')}
      >
        <Sun size={14} aria-hidden />
        Light
      </button>
      <button
        type="button"
        aria-pressed={theme === 'dark'}
        onClick={() => choose('dark')}
      >
        <Moon size={14} aria-hidden />
        Dark
      </button>
    </div>
  )
}

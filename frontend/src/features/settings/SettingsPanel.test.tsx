import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import i18next from '../../shared/i18n/setup'
import SettingsPanel from './SettingsPanel'

afterEach(() => i18next.changeLanguage('en'))

const radios = (html: string) =>
  [...html.matchAll(/<button[^>]*role="radio"[^>]*>([^<]*)<\/button>/g)].map(
    (m) => m[1],
  )

describe('Settings (D56, D62): the Language row', () => {
  it('English reads as today, with the Language row: English | עברית, each in its own language', () => {
    const html = renderToStaticMarkup(<SettingsPanel />)
    expect(radios(html)).toEqual([
      'Light',
      'Dark',
      'Auto',
      'English',
      'עברית',
      'Pairs',
      'Pigtails',
    ])
    expect(html).toContain('>Theme<')
    expect(html).toContain('>Language<')
    expect(html).toContain('>HDFs and panels<')
    expect(html).toContain('Auto follows the system.')
    expect(html).toContain(
      'A face&#x27;s own Pairs | Pigtails switch changes that face only, until you reload.',
    )
    expect(html).toContain('Kept in this browser.')
    expect(html).toMatch(/<button[^>]*lang="he"[^>]*>עברית</)
    expect(html).toMatch(/<button[^>]*lang="en"[^>]*>English</)
    expect(html).toMatch(/aria-checked="true"[^>]*>English</)
  })

  it('in Hebrew every word of the panel is Hebrew; the language names stay themselves', () => {
    i18next.changeLanguage('he')
    const html = renderToStaticMarkup(<SettingsPanel />)
    expect(radios(html)).toEqual([
      'בהירה',
      'כהה',
      'אוטומטית',
      'English',
      'עברית',
      'זוגות',
      'פיגטיילים',
    ])
    expect(html).toContain('>ערכת צבעים<')
    expect(html).toContain('>שפה<')
    expect(html).not.toMatch(/>[^<]*\b(Theme|Language|Kept|Auto)\b/)
  })
})

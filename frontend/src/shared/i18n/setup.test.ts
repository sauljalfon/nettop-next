import { describe, expect, it } from 'vitest'
import i18next from './setup'
import { enResources, heResources } from './resources'
import type { HebrewOf } from './types'

describe('the i18next instance', () => {
  it('starts in English, falls back to English, and knows every namespace', () => {
    expect(i18next.isInitialized).toBe(true)
    expect(i18next.language).toBe('en')
    expect(i18next.options.fallbackLng).toEqual(['en'])
    for (const ns of Object.keys(enResources))
      expect(i18next.hasResourceBundle('en', ns)).toBe(true)
    expect(Object.keys(heResources).sort()).toEqual(
      Object.keys(enResources).sort(),
    )
  })

  it('reads the approved glossary', () => {
    expect(i18next.t('common:node')).toBe('Node')
    expect(i18next.t('common:node', { lng: 'he' })).toBe('צומת')
    // The owner's one change (2026-12-14): a panel's position is a port too.
    expect(i18next.t('common:position', { lng: 'he' })).toBe('פורט')
    expect(i18next.t('common:port', { lng: 'he' })).toBe('פורט')
    expect(i18next.t('common:conceptual', { lng: 'he' })).toBe('לוגי')
  })

  it('"then" turns with the language (D62 rule 7)', () => {
    expect(i18next.t('common:then')).toBe('→')
    expect(i18next.t('common:then', { lng: 'he' })).toBe('←')
  })
})

// Type checks, enforced by `npm run typecheck`.
describe('typed keys and HebrewOf', () => {
  it('compiles only what is right', () => {
    const en = { a: 'A', cables_one: 'cable', cables_other: 'cables' } as const
    const ok = {
      a: 'א',
      cables_one: 'כבל אחד',
      cables_two: 'שני כבלים',
      cables_other: 'כבלים',
    } satisfies HebrewOf<typeof en>
    const noTwo = {
      a: 'א',
      cables_one: 'כבל',
      cables_other: 'כבלים',
    } satisfies HebrewOf<typeof en>
    // @ts-expect-error a Hebrew key is missing
    const missing = { a: 'א' } satisfies HebrewOf<typeof en>
    // @ts-expect-error a Hebrew plural without _other
    const noOther = { a: 'א', cables_one: 'כבל' } satisfies HebrewOf<typeof en>
    const extra = {
      ...ok,
      // @ts-expect-error a key English does not have
      b: 'ב',
    } satisfies HebrewOf<typeof en>
    expect([ok, noTwo, missing, noOther, extra]).toHaveLength(5)
    // @ts-expect-error an unknown key does not build
    expect(i18next.t('common:noSuchKey')).toBe('noSuchKey')
  })
})

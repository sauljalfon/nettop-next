import i18next from 'i18next'
import { describe, expect, it } from 'vitest'
import { say } from './say'

// This file never imports ./setup itself: the words must still be there, as
// they are for a swept pure module's existing tests (the Vitest setup file and
// say.ts both start the instance).
describe('the words without importing setup', () => {
  it('i18next is ready in English and say reads the glossary', () => {
    expect(i18next.isInitialized).toBe(true)
    expect(i18next.t('common:save')).toBe('Save')
    expect(say('common:node')).toEqual([{ text: 'Node' }])
  })
})

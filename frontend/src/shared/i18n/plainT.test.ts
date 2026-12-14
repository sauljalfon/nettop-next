import i18next from 'i18next'
import { describe, expect, it } from 'vitest'

// Nothing here imports ./setup or ./say: a pure module calling i18next.t has
// its words in every test through the Vitest setup file (vite.config.ts).
describe('i18next.t in a test that imports nothing of ours', () => {
  it('is ready, in English', () => {
    expect(i18next.isInitialized).toBe(true)
    expect(i18next.t('common:cable')).toBe('Cable')
  })
})

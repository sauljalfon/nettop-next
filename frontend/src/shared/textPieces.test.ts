import { describe, expect, it } from 'vitest'
import { optionText, piecesText } from './textPieces'

const LRM = '‎'

describe('optionText: names inside an <option>, which cannot hold a <bdi>', () => {
  it('marks the text after a name left-to-right, after its leading separator', () => {
    expect(optionText([{ name: 'ארון 03' }, { text: ' · 12U' }])).toBe(
      `ארון 03 · ${LRM}12U`,
    )
    expect(optionText([{ name: 'ארון 03' }, { text: ' (2)' }])).toBe(
      `ארון 03 (${LRM}2)`,
    )
  })

  it('keeps "<name> ·" whole, so a search by the name and its separator still finds it', () => {
    expect(
      optionText([{ name: 'Rack A03' }, { text: ' · 12U' }]).startsWith(
        'Rack A03 ·',
      ),
    ).toBe(true)
  })

  it('leaves text before any name, and a lone name, as they are', () => {
    expect(optionText([{ text: 'Rack ' }, { name: 'A' }])).toBe('Rack A')
    expect(optionText([{ name: 'פאנל ראשי 1' }])).toBe('פאנל ראשי 1')
  })

  it('reads the same as piecesText once the marks are removed', () => {
    const pieces = [{ name: 'פאנל ראשי 1' }, { text: ' · 41 free' }]
    expect(optionText(pieces).replaceAll(LRM, '')).toBe(piecesText(pieces))
  })
})

describe('the code piece (D62 rule 2)', () => {
  it('piecesText reads a code as its text', () => {
    expect(
      piecesText([{ code: 'U9–11' }, { text: ' · ' }, { name: 'EDGE-17' }]),
    ).toBe('U9–11 · EDGE-17')
  })
  it('optionText marks the text after a code left-to-right in English, like a name', () => {
    expect(optionText([{ code: 'U5' }, { text: ' · 12U' }])).toBe(
      `U5 · ${LRM}12U`,
    )
  })
})

describe('optionText in Hebrew text: a right-to-left mark after a name', () => {
  const RLM = '‏'
  it('a Hebrew sentence after a Hebrew name ending in a digit keeps its place', () => {
    expect(
      optionText([{ name: 'ארון 03' }, { text: ' · 12U פנויות' }], 'rtl'),
    ).toBe(`ארון 03 · ${RLM}12U פנויות`)
  })
  it('English text is as before when the direction is ltr or not given', () => {
    const pieces = [{ name: 'ארון 03' }, { text: ' · 12U' }]
    expect(optionText(pieces, 'ltr')).toBe(optionText(pieces))
  })
  it('reads the same as piecesText once the marks are removed', () => {
    const pieces = [{ name: 'פאנל ראשי 1' }, { text: ' · 41 פנויים' }]
    expect(optionText(pieces, 'rtl').replaceAll(RLM, '')).toBe(
      piecesText(pieces),
    )
  })
})

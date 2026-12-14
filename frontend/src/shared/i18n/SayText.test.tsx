import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import i18next from './setup'
import Say from './SayText'
import type { SayKey } from './say'

beforeAll(() => {
  i18next.addResourceBundle('en', 'sample2', {
    saved: 'Details of <name/> saved',
    range: '{{count}} free · <range/>',
  })
  i18next.addResourceBundle('he', 'sample2', {
    saved: 'הפרטים של <name/> נשמרו',
    range: '{{count}} פנויות · <range/>',
  })
})
afterEach(() => i18next.changeLanguage('en'))

const k = (key: string) => key as SayKey

describe('<Say>: a sentence with its names as <bdi> (D62 rule 2)', () => {
  it('renders the name as a Name: a bdi with dir auto', () => {
    const html = renderToStaticMarkup(
      <Say k={k('sample2:saved')} parts={{ name: { name: 'EDGE-17' } }} />,
    )
    expect(html).toBe(
      'Details of <bdi dir="auto" lang="en" title="EDGE-17" class="name-plain">EDGE-17</bdi> saved',
    )
  })

  it('a Hebrew name inside a Hebrew sentence keeps its own bdi', () => {
    i18next.changeLanguage('he')
    const html = renderToStaticMarkup(
      <Say k={k('sample2:saved')} parts={{ name: { name: 'בניין ב׳' } }} />,
    )
    expect(html).toContain('הפרטים של <bdi dir="auto" lang="he"')
    expect(html).toContain('>בניין ב׳</bdi> נשמרו')
  })

  it('renders a code as a left-to-right bdi, with the count', () => {
    const html = renderToStaticMarkup(
      <Say
        k={k('sample2:range')}
        values={{ count: 3 }}
        parts={{ range: { code: 'U9–11' } }}
      />,
    )
    expect(html).toBe('3 free · <bdi dir="ltr" class="code">U9–11</bdi>')
  })
})

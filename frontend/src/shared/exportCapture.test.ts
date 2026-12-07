import { beforeEach, expect, it, vi } from 'vitest'

const getFontEmbedCSS = vi.fn()
const toCanvas = vi.fn()
vi.mock('html-to-image', () => ({ getFontEmbedCSS, toCanvas }))

const node = {} as HTMLElement
const size = { width: 10, height: 20, pixelRatio: 2 }

beforeEach(() => {
  vi.resetModules()
  getFontEmbedCSS.mockReset()
  toCanvas.mockReset()
  toCanvas.mockResolvedValue('canvas')
})

it('Eng-6 a capture embeds the app fonts, so Hebrew is drawn in Plex and not a fallback', async () => {
  getFontEmbedCSS.mockResolvedValue(
    "@font-face{font-family:'IBM Plex Sans Hebrew';src:url(data:font/woff2;base64,AAAA)}",
  )
  const { captureCanvas } = await import('./exportCapture')
  await captureCanvas(node, size)
  const options = toCanvas.mock.calls[0][1]
  expect(options.skipFonts).not.toBe(true)
  expect(options.fontEmbedCSS).toContain('IBM Plex Sans Hebrew')
  expect(options).toMatchObject(size)
})

it('the fonts are fetched once for every capture in a session', async () => {
  getFontEmbedCSS.mockResolvedValue('@font-face{}')
  const { captureCanvas } = await import('./exportCapture')
  await captureCanvas(node, size)
  await captureCanvas(node, size)
  expect(getFontEmbedCSS).toHaveBeenCalledTimes(1)
  expect(toCanvas).toHaveBeenCalledTimes(2)
})

it('if the fonts cannot be read the export still happens, in system fonts, and asks again next time', async () => {
  getFontEmbedCSS.mockRejectedValueOnce(new Error('offline'))
  getFontEmbedCSS.mockResolvedValueOnce('@font-face{}')
  const { captureCanvas } = await import('./exportCapture')
  await captureCanvas(node, size)
  expect(toCanvas.mock.calls[0][1].skipFonts).toBe(true)
  await captureCanvas(node, size)
  expect(toCanvas.mock.calls[1][1].fontEmbedCSS).toBe('@font-face{}')
})

it('the embedded CSS names Saira for Latin and Plex Hebrew for Hebrew', async () => {
  getFontEmbedCSS.mockResolvedValue(
    "@font-face{font-family:'Saira Semi Condensed';src:url(data:font/woff2;base64,AAAA)}@font-face{font-family:'IBM Plex Sans Hebrew';src:url(data:font/woff2;base64,BBBB)}",
  )
  const { captureCanvas } = await import('./exportCapture')
  await captureCanvas(node, size)
  const css = toCanvas.mock.calls[0][1].fontEmbedCSS
  expect(css).toContain('Saira Semi Condensed')
  expect(css).toContain('IBM Plex Sans Hebrew')
})

import type { Options } from 'html-to-image/lib/types'

/**
 * The app's fonts (Saira Semi Condensed, IBM Plex Sans Hebrew and IBM Plex Mono,
 * loaded by @fontsource) as CSS with the font files
 * inlined, read once per session. A captured picture is an SVG drawn as an
 * image, and an image cannot see the page's fonts: without this a Hebrew name
 * is drawn in whatever fallback font the machine has.
 */
let fonts: Promise<string> | undefined

async function fontCSS(node: HTMLElement): Promise<string> {
  const { getFontEmbedCSS } = await import('html-to-image')
  fonts ??= getFontEmbedCSS(node).catch((error) => {
    fonts = undefined // ask again on the next export
    throw error
  })
  return fonts
}

/**
 * html-to-image's toCanvas with the app's fonts embedded. If the fonts cannot be
 * read the export still happens, in system fonts.
 */
export async function captureCanvas(
  node: HTMLElement,
  options: Omit<Options, 'fontEmbedCSS' | 'skipFonts'>,
): Promise<HTMLCanvasElement> {
  const { toCanvas } = await import('html-to-image')
  let fontOptions: Pick<Options, 'fontEmbedCSS' | 'skipFonts'>
  try {
    fontOptions = { fontEmbedCSS: await fontCSS(node) }
  } catch {
    fontOptions = { skipFonts: true }
  }
  return toCanvas(node, { ...options, ...fontOptions })
}

/**
 * Text with each name kept as its own piece, so the UI can isolate names in
 * <bdi>. A code (a unit "U9–11", an IP, a port range) is its own piece too
 * (D62): always left to right, whatever the language around it.
 */
export type TextPiece = { text: string } | { name: string } | { code: string }

const pieceText = (p: TextPiece) =>
  'name' in p ? p.name : 'code' in p ? p.code : p.text

/** The pieces read as one plain string (titles, search, export). */
export const piecesText = (pieces: readonly TextPiece[]) =>
  pieces.map(pieceText).join('')

const LRM = '‎'
const RLM = '‏'

/**
 * The pieces as one string for an <option>, which cannot hold a <bdi>: the text
 * after a name or a code gets a mark in the text's own direction after its
 * leading separator, so a Hebrew name ending in a digit keeps its place
 * ("ארון 03 · 12U", not "12 · 03 ארוןU"). `dir` is the direction of the words
 * around the names: left to right in English, right to left in Hebrew.
 */
export const optionText = (
  pieces: readonly TextPiece[],
  dir: 'ltr' | 'rtl' = 'ltr',
) => {
  const mark = dir === 'rtl' ? RLM : LRM
  return pieces
    .map((p, i) =>
      'text' in p && i > 0 && !('text' in pieces[i - 1]!)
        ? p.text.replace(/^([\s·(]*)/, `$1${mark}`)
        : pieceText(p),
    )
    .join('')
}

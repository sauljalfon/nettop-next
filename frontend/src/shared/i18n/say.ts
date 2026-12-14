// Sentences as pieces (D62 rule 2): a sentence names its user-given parts as
// self-closing tags ("Details of <name/> saved", "הפרטים של <name/> נשמרו"),
// and `say` splits the translated sentence on them, so every name stays a
// `{ name }` piece and every code a `{ code }` piece in both languages. A name
// or a code is never an {{interpolation}}.
//
// `say` reads the language when it is called and does not subscribe to it: a
// component that memoises its result lists the language in the memo's deps.

import type { ParseKeys, TOptions } from 'i18next'
import type { TextPiece } from '../textPieces'
import type { Namespace } from './resources'
import i18next from './setup'

/** Every key of every namespace, written `ns:key` (a `common` key also bare). */
export type SayKey = ParseKeys<Namespace[]>

/** What a tag stands for: a user-given name, or a code read left to right. */
export type Part = { name: string } | { code: string }
export type Parts = Readonly<Record<string, Part>>

/**
 * The values of a sentence: `count` picks the plural; a number is written
 * plain unless the sentence asks for `{{count, grouped}}`.
 */
export type SayValues = TOptions & Readonly<Record<string, unknown>>

const TAG = /<(\w+)\s*\/>/g

/** A translated sentence split on its tags; a tag with no part stays as text. */
export function splitTags(sentence: string, parts: Parts): TextPiece[] {
  const pieces: TextPiece[] = []
  const text = (t: string) => {
    if (!t) return
    const last = pieces[pieces.length - 1]
    if (last && 'text' in last) last.text += t
    else pieces.push({ text: t })
  }
  let at = 0
  for (const m of sentence.matchAll(TAG)) {
    text(sentence.slice(at, m.index))
    const part = parts[m[1]!]
    if (part)
      pieces.push('name' in part ? { name: part.name } : { code: part.code })
    else text(m[0])
    at = m.index! + m[0].length
  }
  text(sentence.slice(at))
  return pieces
}

/** The sentence of `key` in the current language, as pieces. */
export function say(
  key: SayKey,
  values: SayValues = {},
  parts: Parts = {},
): TextPiece[] {
  const sentence = (i18next.t as (k: string, o: TOptions) => string)(
    key,
    values,
  )
  return splitTags(sentence, parts)
}

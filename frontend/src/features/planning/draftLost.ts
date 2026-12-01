import { plural } from '../physical/text'

/** The second sentence of the Delete draft confirm: what is lost and what is not. */
export const lostLine = (changes: number) =>
  `Its ${plural(changes, 'change')} ${changes === 1 ? 'is' : 'are'} lost. Installed does not change.`

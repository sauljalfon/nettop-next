import { nameLang } from './nameDir'

/**
 * A user-given name as page text: isolated, so Hebrew never reorders beside
 * digits or English. `dir="auto"` is on the element itself, so when it is the
 * one that cuts the name with an ellipsis (display: block) a Hebrew name loses
 * its end, not its beginning.
 *
 * D55: a name is a chip only on hardware (tapes, faceplates, rack units, HDF
 * and path plates) and on the tree (cards, frames); there the caller passes
 * `variant="chip"` and the surrounding hardware or card draws it. Everywhere
 * else (tables, lists, drawers, confirms, toasts) it is `plain`, the default:
 * bold text.
 *
 * `lang` follows the name's own letters (S6, D62), so a Hebrew name is read
 * with a Hebrew voice inside English text and a Latin one with an English
 * voice inside Hebrew.
 */
export default function Name({
  text,
  className,
  variant = 'plain',
}: {
  text: string
  className?: string
  variant?: 'chip' | 'plain'
}) {
  const base = variant === 'chip' ? 'name-chip' : 'name-plain'
  return (
    <bdi
      dir="auto"
      lang={nameLang(text)}
      title={text}
      className={className ? `${base} ${className}` : base}
    >
      {text}
    </bdi>
  )
}

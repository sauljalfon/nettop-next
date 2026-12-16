/**
 * The label offered to the next cable patched in the session: `prev` with its
 * trailing number one up, zero padding kept ("A3-07" → "A3-08", "C-099" →
 * "C-100", "C-99" → "C-100"), skipping any label in `used` (Installed's and the
 * draft's, case ignored). Undefined when `prev` does not end in a number.
 */
export function nextLabel(
  prev: string | undefined,
  used: Iterable<string>,
): string | undefined {
  const match = /^(.*?)(\d+)$/s.exec(prev ?? '')
  if (!match) return undefined
  const [, head, digits] = match
  const taken = new Set<string>()
  for (const label of used) taken.add(label.toLowerCase())
  let n = BigInt(digits)
  // Each used label can push the offer on by one at most: this always ends.
  for (let i = 0; i <= taken.size; i++) {
    n += 1n
    const next = head + n.toString().padStart(digits.length, '0')
    if (!taken.has(next.toLowerCase())) return next
  }
  return undefined
}

/** The details the Label field sends with a cable: the trimmed text, none when empty. */
export function cableDetails(text: string): { label: string } | undefined {
  const label = text.trim()
  return label ? { label } : undefined
}

/** The Label field after a cable is made with `sent`: the next label, or empty. */
export function labelAfter(sent: string, used: Iterable<string>): string {
  return nextLabel(sent.trim(), used) ?? ''
}

/** The labels already used: the snapshot's cables (Installed and the draft) and those just made. */
export function usedLabels(
  links: Iterable<{ label?: string }>,
  made: Iterable<string | undefined> = [],
): string[] {
  const out: string[] = []
  for (const l of links) if (l.label) out.push(l.label)
  for (const label of made) if (label) out.push(label)
  return out
}

/**
 * A range's labels, one per cable: the Label field's text on the first, then
 * one up per cable (`nextLabel`, used labels skipped). A label with no number
 * goes on the first cable only; an empty field labels none.
 */
export function rangeLabels(
  first: string,
  count: number,
  used: Iterable<string>,
): (string | undefined)[] {
  const out: (string | undefined)[] = []
  const taken = [...used]
  let label: string | undefined = first.trim() || undefined
  for (let i = 0; i < count; i++) {
    out.push(label)
    if (!label) continue
    taken.push(label)
    label = nextLabel(label, taken)
  }
  return out
}

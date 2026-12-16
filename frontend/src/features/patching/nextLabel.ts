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

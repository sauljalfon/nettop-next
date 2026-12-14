import type { ReactNode } from 'react'

export type Fact = { value: ReactNode; label: string }

/**
 * A page's facts strip (D66, R5): each fact its value over its label, on the
 * title's line (PageHead's `facts`). The label comes first in the markup, as a
 * `dl` wants; the CSS draws the value on top.
 */
export default function Facts({ items }: { items: Fact[] }) {
  if (items.length === 0) return null
  return (
    <dl className="facts">
      {items.map((f) => (
        <div className="fact" key={f.label}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  )
}

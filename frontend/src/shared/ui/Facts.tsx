import type { ReactNode } from 'react'

export type Fact = { value: ReactNode; label: string }

/**
 * A page's facts strip (D66, R5): each fact its value over its label, on the
 * title's line (PageHead's `facts`). The label comes first in the markup, as a
 * `dl` wants; the CSS draws the value on top. `inline` draws the same with
 * spans, for a place that takes phrasing content only (a site card's button).
 */
export default function Facts({
  items,
  testId,
  inline = false,
}: {
  items: Fact[]
  testId?: string
  inline?: boolean
}) {
  if (items.length === 0) return null
  if (inline)
    return (
      <span className="facts" data-testid={testId}>
        {items.map((f) => (
          <span className="fact" key={f.label}>
            <span className="fact-label">{f.label}</span>
            <span className="fact-value">{f.value}</span>
          </span>
        ))}
      </span>
    )
  return (
    <dl className="facts" data-testid={testId}>
      {items.map((f) => (
        <div className="fact" key={f.label}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  )
}

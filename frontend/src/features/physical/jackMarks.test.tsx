import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { indexSnapshot } from '../map/snapshotIndex'
import { physicalSnapshot } from './testFixture'
import { faceFor, type Face } from './equipmentModel'
import FaceView from './FaceView'

const s = physicalSnapshot()
const index = indexSnapshot(s)
const edge = s.equipment.find((e) => e.id === 'EDGE-17')!

function draw(change?: (face: Extract<Face, { kind: 'switch' }>) => void) {
  const face = faceFor(index, edge, undefined, {}) as Extract<
    Face,
    { kind: 'switch' }
  >
  change?.(face)
  return renderToStaticMarkup(
    <FaceView
      equipment={edge}
      face={face}
      meta={null}
      networks={s.networks}
      colors={new Map(s.networks.map((n) => [n.id, '#2f6fdd']))}
      tooltip={() => ''}
      onSelect={() => undefined}
      onSide={() => undefined}
    />,
  )
}
const cells = (html: string) =>
  [...html.matchAll(/<button[^>]*data-testid="face-endpoint"[^>]*>/g)].map(
    (m) => m[0],
  )

describe('the jack marks (D55): a link light on a cabled jack, a quiet fault', () => {
  it('a cabled jack carries data-link; a free jack does not', () => {
    const all = cells(draw())
    const cabled = all.filter((c) => c.includes('data-state="cabled"'))
    const free = all.filter((c) => c.includes('data-state="free"'))
    expect(cabled.length).toBeGreaterThan(0)
    expect(free.length).toBeGreaterThan(0)
    for (const c of cabled) expect(c).toContain('data-link="true"')
    for (const c of free) expect(c).not.toContain('data-link')
  })

  it('a faulty cabled jack has the state, no network fill and no link light', () => {
    const html = draw((face) => {
      const cell = face.rows.flat().find((c) => c.cabled)!
      cell.portState = 'faulty'
    })
    const faulty = cells(html).find((c) =>
      c.includes('data-port-state="faulty"'),
    )!
    expect(faulty).toBeDefined()
    expect(faulty).not.toContain('background-color')
    expect(faulty).not.toContain('data-link')
  })

  it('reserved and disabled jacks keep the hatch and have no link light', () => {
    for (const state of ['reserved', 'disabled'] as const) {
      const html = draw((face) => {
        face.rows.flat().find((c) => c.cabled)!.portState = state
      })
      const one = cells(html).find((c) =>
        c.includes(`data-port-state="${state}"`),
      )!
      expect(one).not.toContain('data-link')
    }
  })

  it('the legend lists Link, and Faulty only when a jack is faulty', () => {
    expect(draw()).toContain('data-testid="legend-link"')
    expect(draw()).not.toContain('legend-fault')
    const html = draw((face) => {
      face.rows.flat()[0].portState = 'faulty'
    })
    expect(html).toContain('data-testid="legend-state"')
  })
})

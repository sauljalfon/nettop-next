import Chip from '../../shared/ui/Chip'
import Name from '../../shared/ui/Name'
import { piecesText } from '../../shared/textPieces'
import { neighbourPieces } from './equipmentModel'
import PageHead from '../../shared/ui/PageHead'
import type { Breadcrumb } from './history'
import type { PhysicalLocation } from './location'
import MoreMenu, { type MenuItem } from './MoreMenu'
import NumberingSwitch from './NumberingSwitch'

/**
 * The equipment page's heading: Back and the breadcrumb, the equipment's name as
 * the title, and on the right ‹ previous · next ›, Front/Rear, Pairs | Pigtails,
 * Open in inventory and the ⋯ menu. Long names truncate at their end.
 */
export default function EquipmentBar({
  crumbs,
  canBack,
  onBack,
  onNavigate,
  previous,
  next,
  onOpen,
  proposed,
  side,
  sideNames,
  onSide,
  numberingIds,
  onOpenInventory,
  menuItems,
  menuOpenerKey,
}: {
  /** Sites down to this equipment (the last one). */
  crumbs: readonly Breadcrumb[]
  canBack: boolean
  onBack: () => void
  onNavigate: (location: PhysicalLocation) => void
  previous?: { id: string; name: string }
  next?: { id: string; name: string }
  onOpen: (equipmentId: string) => void
  proposed: boolean
  /** Set for a panel or HDF: Front/Rear. */
  side?: 'front' | 'rear'
  /** What the two sides are called ("Front · copper" for a Lancast); absent: Front, Rear. */
  sideNames?: Record<'front' | 'rear', string>
  onSide: (side: 'front' | 'rear') => void
  /** An HDF: Pairs | Pigtails. */
  numberingIds?: readonly string[]
  /** Absent for a rack item. */
  onOpenInventory?: () => void
  menuItems: readonly MenuItem[]
  menuOpenerKey: string
}) {
  const here = crumbs[crumbs.length - 1]
  // ‹ › are named with the neighbour (Phys-13).
  const previousLabel =
    previous && piecesText(neighbourPieces('previous', previous.name))
  const nextLabel = next && piecesText(neighbourPieces('next', next.name))
  const piecesOf = (c: Breadcrumb, i: number) =>
    i === 0 ? [{ text: c.label }] : [{ name: c.label }]
  return (
    <PageHead
      testId="equipment-bar"
      back={{ label: 'Back', onClick: onBack, disabled: !canBack }}
      crumbs={crumbs.map((c, i) => ({
        pieces: piecesOf(c, i),
        onClick:
          i < crumbs.length - 1 ? () => onNavigate(c.location) : undefined,
      }))}
      title={<Name text={here.label} className="name-cut" />}
      meta={
        proposed && (
          <Chip kind="proposed" className="proposed-tag" testId="proposed-tag">
            Proposed
          </Chip>
        )
      }
      actions={
        <>
          {previous && (
            <button
              className="btn neighbour"
              aria-label={previousLabel}
              title={previousLabel}
              onClick={() => onOpen(previous.id)}
            >
              ‹ <Name text={previous.name} className="name-cut" />
            </button>
          )}
          {next && (
            <button
              className="btn neighbour"
              aria-label={nextLabel}
              title={nextLabel}
              onClick={() => onOpen(next.id)}
            >
              <Name text={next.name} className="name-cut" /> ›
            </button>
          )}
          {side && (
            <div className="seg side-switch" role="group" aria-label="Side">
              {(['front', 'rear'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={side === s}
                  className={side === s ? 'active' : ''}
                  onClick={() => onSide(s)}
                >
                  {sideNames?.[s] ?? (s === 'front' ? 'Front' : 'Rear')}
                </button>
              ))}
            </div>
          )}
          {numberingIds && numberingIds.length > 0 && (
            <NumberingSwitch equipmentIds={numberingIds} />
          )}
          {onOpenInventory && (
            <button type="button" className="btn" onClick={onOpenInventory}>
              Open in inventory
            </button>
          )}
          <MoreMenu items={menuItems} openerKey={menuOpenerKey} />
        </>
      }
    />
  )
}

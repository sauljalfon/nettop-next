import Chip from '../../shared/ui/Chip'
import Name from '../../shared/ui/Name'
import { piecesText } from '../../shared/textPieces'
import { neighbourPieces } from './equipmentModel'
import PageHead from '../../shared/ui/PageHead'
import Facts, { type Fact } from '../../shared/ui/Facts'
import Icon from '../../shared/ui/Icon'
import type { Breadcrumb } from './history'
import type { PhysicalLocation } from './location'
import MoreMenu, { type MenuItem } from './MoreMenu'
import NumberingSwitch from './NumberingSwitch'

/**
 * The equipment page's heading (R5): Back and the breadcrumb (the only place
 * the path is written), the equipment's name as the title (two lines at most),
 * its facts strip, and on the right ‹ › (icon buttons named with the
 * neighbour), Front/Rear, Pairs | Pigtails, Edit details, Open in inventory and
 * the ⋯ menu.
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
  facts,
  onEditDetails,
  editWhy,
  editOpener,
  menuItems,
  menuOpenerKey,
}: {
  /** The facts strip on the title's line. */
  facts?: Fact[]
  /** Opens the details editor under the head. */
  onEditDetails?: () => void
  /** M7 T6: why this account cannot edit them: the button stays, off, with the reason. */
  editWhy?: string
  /** The `data-opener` key of Edit details: the editor gives the focus back to it. */
  editOpener?: string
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
      title={<Name text={here.label} />}
      facts={facts && <Facts items={facts} testId="equipment-facts" />}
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
              type="button"
              className="btn icon neighbour"
              aria-label={previousLabel}
              title={previousLabel}
              onClick={() => onOpen(previous.id)}
            >
              <Icon name="previous" />
            </button>
          )}
          {next && (
            <button
              type="button"
              className="btn icon neighbour"
              aria-label={nextLabel}
              title={nextLabel}
              onClick={() => onOpen(next.id)}
            >
              <Icon name="next" />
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
          {onEditDetails && (
            <button
              type="button"
              className="btn labelled"
              title={editWhy ?? 'Edit details'}
              aria-disabled={editWhy ? true : undefined}
              data-opener={editOpener}
              onClick={onEditDetails}
            >
              <Icon name="edit" />
              <span className="btn-label">Edit details</span>
            </button>
          )}
          {onOpenInventory && (
            <button
              type="button"
              className="btn labelled"
              title="Open in inventory"
              onClick={onOpenInventory}
            >
              <Icon name="inventory" />
              <span className="btn-label">Open in inventory</span>
            </button>
          )}
          <MoreMenu items={menuItems} openerKey={menuOpenerKey} />
        </>
      }
    />
  )
}

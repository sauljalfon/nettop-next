import { useContext, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePageLeft } from '../../shared/pageLeft'
import Name from '../../shared/ui/Name'
import NetworkBadge from '../map/NetworkBadge'
import { colorOf } from '../map/networkColors'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { useInlineDialog } from '../planning/useInlineDialog'
import { CableActions } from './cableActions'
import { cableCardModel } from './cableRows'
import './pathBar.css'

/**
 * The small card a cable line opens (D52): the cable's label or ID, its network,
 * status and notes, its two ends and Go to cable. It sits beside the line it
 * opened from (fixed, clamped to the page); Esc closes it and the focus returns
 * to the line (`useInlineDialog`, the opener marked by `openerKey`).
 */
export default function CableCard({
  index,
  colors,
  linkId,
  anchor,
  openerKey,
  onClose,
}: {
  index: SnapshotIndex
  colors: ReadonlyMap<string, string>
  linkId: string
  /** The cable line's box in the window. */
  anchor: DOMRect
  openerKey: string
  onClose: () => void
}) {
  const model = cableCardModel(index, linkId)
  const { goToCable } = useContext(CableActions)
  const dialog = useInlineDialog<HTMLDivElement>(onClose, openerKey)
  const box = dialog.ref
  const floor = usePageLeft()
  const [at, setAt] = useState({ left: -9999, top: -9999 })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    const left = Math.max(
      floor + 8,
      Math.min(
        anchor.left + anchor.width / 2 - width / 2,
        window.innerWidth - width - 8,
      ),
    )
    // Above the line when it is near the bottom, else just under it.
    const below = anchor.bottom + 8
    const top =
      below + height > window.innerHeight - 8
        ? Math.max(8, anchor.top - height - 8)
        : below
    setAt({ left, top })
  }, [anchor, model?.id, floor])
  // Outside clicks close it, like the other popovers.
  useLayoutEffect(() => {
    const outside = (event: MouseEvent) => {
      const target = event.target as Element
      // Another cable line closes this card by opening its own.
      if (
        !box.current?.contains(target) &&
        !target.closest(`[data-opener="${CSS.escape(openerKey)}"]`)
      )
        onClose()
    }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [onClose, openerKey, box])
  if (!model) return null
  return createPortal(
    <div
      {...dialog}
      className="cable-card"
      role="dialog"
      aria-label={`Cable ${model.id}`}
      data-testid="cable-card"
      style={{ left: at.left, top: at.top }}
    >
      <h3>
        <Name text={model.title} />
      </h3>
      {model.title !== model.id && (
        <p className="cable-id-line">
          <Name text={model.id} />
        </p>
      )}
      <dl>
        <dt>Network</dt>
        <dd data-testid="cable-network">
          {model.network ? (
            <NetworkBadge
              name={model.network.name}
              color={colorOf(colors, model.network.id)}
            />
          ) : (
            '—'
          )}
        </dd>
        <dt>Status</dt>
        <dd>{model.status || '—'}</dd>
        <dt>Notes</dt>
        <dd>{model.notes ? <Name text={model.notes} /> : '—'}</dd>
        {model.ends.map((end) => (
          <div
            key={end.side}
            className="cable-end"
            data-testid={`cable-end-${end.side.toLowerCase()}`}
          >
            <dt>{end.side} end</dt>
            <dd>
              <Name text={end.equipmentName} /> · <Name text={end.port} />
            </dd>
          </div>
        ))}
      </dl>
      {goToCable && (
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            onClose()
            goToCable(model.id)
          }}
        >
          Go to cable
        </button>
      )}
    </div>,
    document.body,
  )
}

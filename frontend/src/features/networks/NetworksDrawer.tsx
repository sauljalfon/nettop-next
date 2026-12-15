import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { networkUsage } from '../../shared/api'
import type { Snapshot } from '../../shared/types'
import '../inspector/inspector.css'
import { colorOf, networkColors } from '../map/networkColors'
import AddNetwork from './AddNetwork'
import ColorPicker from './ColorPicker'
import { failure, isGone } from './failure'
import { activeDeviceCounts } from './model'
import NetworkRow, { type RowMode } from './NetworkRow'
import RemoveNetwork, { type RemoveCheck } from './RemoveNetwork'
import './networks.css'
import { useWhyNot } from '../account/session'
import WhyLine from '../account/WhyLine'
import type { TextPiece } from '../../shared/textPieces'

/** The one open form: a rename or picker on a network, its remove check, or the add form. */
type Open =
  | { kind: 'rename' | 'picker' | 'checking'; id: string }
  | { kind: 'remove'; id: string; check: RemoveCheck }
  | { kind: 'add' }

/**
 * Networks in snapshot order with their stored colours and active-device
 * counts: a swatch opens the colour picker, the pencil renames in place,
 * `Remove…` asks the server what uses the network first, and a quiet last row
 * adds one. One form is open at a time. `onChanged` refetches the topology and
 * plans; this component never edits a snapshot itself.
 */
export default function NetworksDrawer({
  snapshot,
  onChanged,
}: {
  snapshot: Snapshot
  onChanged: (message: readonly TextPiece[]) => Promise<void>
}) {
  const [open, setOpen] = useState<Open>()
  // M7 T6 (D60): only Admins change networks; anyone else reads them, with why.
  const why = useWhyNot('networks')
  // The role lost meanwhile: the open form goes, and does not come back with it.
  useEffect(() => {
    if (why) setOpen(undefined)
  }, [why])
  const colors = networkColors(snapshot.networks)
  const counts = activeDeviceCounts(snapshot)
  const close = () => setOpen(undefined)
  const n = snapshot.networks.length

  const startRemove = async (id: string) => {
    setOpen({ kind: 'checking', id })
    let check: RemoveCheck
    try {
      check = { usage: await networkUsage(id) }
    } catch (e) {
      check = isGone(e) ? { gone: true } : { error: failure(e) }
    }
    // Only if the check is still the open form: another click replaced it.
    setOpen((now) =>
      now?.kind === 'checking' && now.id === id
        ? { kind: 'remove', id, check }
        : now,
    )
  }

  return (
    <div className="networks-drawer">
      <p className="network-meta">
        {n === 1 ? '1 network' : `${n} networks`}
        {!why && ' · click a swatch to change its colour'}
      </p>
      <table className="port-table network-table" aria-label="Networks">
        <tbody>
          {snapshot.networks.map((network) => {
            const mode: RowMode =
              open && 'id' in open && open.id === network.id
                ? open.kind
                : undefined
            return (
              <Fragment key={network.id}>
                <NetworkRow
                  network={network}
                  networks={snapshot.networks}
                  color={colorOf(colors, network.id)}
                  count={counts.get(network.id) ?? 0}
                  mode={why ? undefined : mode}
                  readOnly={!!why}
                  onOpen={(kind) => setOpen({ kind, id: network.id })}
                  onClose={close}
                  onRemove={() => void startRemove(network.id)}
                  onChanged={onChanged}
                />
                {open?.kind === 'picker' && mode === 'picker' && (
                  <BelowRow>
                    <ColorPicker
                      network={network}
                      networks={snapshot.networks}
                      color={colorOf(colors, network.id)}
                      onChanged={onChanged}
                      onClose={close}
                    />
                  </BelowRow>
                )}
                {open?.kind === 'remove' && mode === 'remove' && (
                  <BelowRow>
                    <RemoveNetwork
                      network={network}
                      check={open.check}
                      onChanged={onChanged}
                      onClose={close}
                    />
                  </BelowRow>
                )}
              </Fragment>
            )
          })}
          {!why && (
            <AddNetwork
              networks={snapshot.networks}
              open={open?.kind === 'add'}
              onOpen={() => setOpen({ kind: 'add' })}
              onClose={close}
              onChanged={onChanged}
            />
          )}
        </tbody>
      </table>
      <WhyLine why={why} />
      <p className="network-note">
        A network can be removed only when nothing uses it, counting devices
        added in any open draft.
      </p>
    </div>
  )
}

/** A form under its row, across every column. */
const BelowRow = ({ children }: { children: ReactNode }) => (
  <tr className="network-below">
    <td colSpan={4}>{children}</td>
  </tr>
)

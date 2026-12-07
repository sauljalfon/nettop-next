import { AlertTriangle, Check } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { updateNetwork } from '../../shared/api'
import type { Network } from '../../shared/types'
import Name from '../../shared/ui/Name'
import { numberOn } from '../map/networkColors'
import { useInlineDialog } from '../planning/useInlineDialog'
import { checkColor, DEFAULT_COLORS } from './colors'
import { failure } from './failure'
import { ErrorLine, opener } from './NetworkRow'
import type { TextPiece } from '../../shared/textPieces'

const HEX = /^#[0-9a-fA-F]{6}$/
const one = (n: number) => n.toFixed(1)

const jack = (hex: string): CSSProperties =>
  ({ '--c': hex, '--num': numberOn(hex) }) as CSSProperties

/** The facts and the verdict for one colour: warnings are never refusals. */
function Verdict({
  hex,
  network,
  networks,
}: {
  hex: string
  network: Network
  networks: readonly Network[]
}) {
  const check = checkColor(hex, network.id, networks)
  if (!check.valid)
    return (
      <p className="field-error">
        Type a colour as # and six hex digits, like #2f6fdb.
      </p>
    )
  return (
    <>
      <p className="network-facts">
        Numbers in {check.number === '#ffffff' ? 'white' : 'ink'}{' '}
        {one(check.numberContrast)}:1 · on the steel plate{' '}
        {one(check.steelContrast)}:1 · nearest network{' '}
        {check.nearestNetwork ? (
          <>
            <Name text={check.nearestNetwork.name} /> ΔE{' '}
            {one(check.nearestNetwork.deltaE)}
          </>
        ) : (
          '—'
        )}{' '}
        · nearest state <Name text={check.nearestState.name} /> ΔE{' '}
        {one(check.nearestState.deltaE)}
      </p>
      {check.warnings.length === 0 ? (
        <div className="network-ok">
          <Check size={14} aria-hidden />
          Easy to tell apart from the other networks and the state colours, in
          light and in dark.
        </div>
      ) : (
        <div className="network-warn" role="status">
          <AlertTriangle size={14} aria-hidden />
          <div>
            <ul>
              {check.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
            <p>You can still use it.</p>
          </div>
        </div>
      )}
    </>
  )
}

/** The colour picker under a network's row. */
export default function ColorPicker({
  network,
  networks,
  color,
  onChanged,
  onClose,
}: {
  network: Network
  networks: readonly Network[]
  color: string
  onChanged: (message: readonly TextPiece[]) => Promise<void>
  onClose: () => void
}) {
  const [hex, setHex] = useState(color)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useInlineDialog<HTMLDivElement>(
    onClose,
    opener('picker', network.id),
  )
  const valid = HEX.test(hex)
  const use = async () => {
    if (!valid || busy) return
    setBusy(true)
    try {
      await updateNetwork(network.id, { color: hex.toLowerCase() })
      await onChanged([
        { text: 'Colour of ' },
        { name: network.name },
        { text: ' changed.' },
      ])
      onClose()
    } catch (e) {
      setError(failure(e))
    } finally {
      setBusy(false)
    }
  }
  const set = (value: string) => {
    setHex(value)
    setError('')
  }
  return (
    <div className="network-well" data-testid="network-picker" {...dialog}>
      <p className="network-label">
        Colour of <Name text={network.name} />
      </p>
      <div className="network-pk-row">
        <input
          type="color"
          className="network-pk-native"
          aria-label="Pick any colour"
          value={valid ? hex.toLowerCase() : color}
          onChange={(e) => set(e.target.value)}
        />
        <input
          className="network-input network-pk-hex"
          aria-label="Hex colour"
          aria-invalid={!valid}
          maxLength={7}
          spellCheck={false}
          value={hex}
          onChange={(e) => set(e.target.value.trim())}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void use()
          }}
        />
        <span
          className="network-pk-preview"
          title="How cabled jacks will look beside a free one"
          style={valid ? jack(hex.toLowerCase()) : undefined}
        >
          <i>7</i>
          <i>8</i>
          <i className="free">9</i>
        </span>
      </div>
      <div className="network-pk-presets">
        {DEFAULT_COLORS.map((c, i) => (
          <button
            key={c.hex}
            className="network-pk-preset"
            style={jack(c.hex)}
            aria-label={`${c.name} ${c.hex}`}
            title={`${c.name} · ${c.hex}`}
            onClick={() => set(c.hex)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <Verdict hex={hex} network={network} networks={networks} />
      {error && <ErrorLine message={error} />}
      <div className="network-buttons">
        <button
          className="btn primary"
          disabled={!valid || busy}
          onClick={() => void use()}
        >
          Use this colour
        </button>
        <button className="btn" disabled={busy} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { getChangeLog, recordedPlansFor } from '../../shared/api'
import type { Endpoint } from '../../shared/types'
import './details.css'
import { historyItems, recordedLine, type FixLine } from './model'
import Name from '../../shared/ui/Name'
import Chip from '../../shared/ui/Chip'

const when = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : ''

/**
 * An equipment's history: its direct fixes and its ports' fixes (newest first,
 * one list; more than ten port fixes of one moment fold into one row) and the
 * recorded plans that added, moved or removed it.
 */
function FixItem({ f }: { f: FixLine }) {
  return (
    <li>
      <time dateTime={f.at}>{when(f.at)}</time>
      <span>
        {f.port !== undefined && (
          <>
            Port <Name text={f.port} />:{' '}
          </>
        )}
        <b>{f.field}</b>:{' '}
        <del>
          <Name text={f.from} />
        </del>{' '}
        →{' '}
        <ins>
          <Name text={f.to} />
        </ins>
      </span>
      {f.note && <span className="who">“{f.note}”</span>}
    </li>
  )
}

export default function HistoryTab({
  equipmentId,
  endpoints,
}: {
  equipmentId: string
  /** The installed snapshot's endpoints, for the ports' names. */
  endpoints: readonly Endpoint[]
}) {
  const portLabels = useMemo(
    () =>
      new Map(
        endpoints
          .filter((p) => p.equipmentId === equipmentId)
          .map((p) => [p.id, p.label]),
      ),
    [endpoints, equipmentId],
  )
  const history = useQuery({
    queryKey: ['history', equipmentId],
    queryFn: async ({ signal }) => {
      const [entries, plans] = await Promise.all([
        getChangeLog('equipment', equipmentId, signal, { withPorts: true }),
        recordedPlansFor(equipmentId, signal),
      ])
      return { entries, plans: plans.map(recordedLine) }
    },
  })
  const fixes = useMemo(
    () => (history.data ? historyItems(history.data.entries, portLabels) : []),
    [history.data, portLabels],
  )
  if (history.isPending) return <p className="muted">Loading the history…</p>
  if (history.isError)
    return (
      <p className="muted" role="alert">
        Could not load the history: {history.error.message}
      </p>
    )
  const { plans } = history.data
  return (
    <div className="inspector-history" data-testid="history">
      <h3 className="inspector-section section-title">Direct fixes</h3>
      {fixes.length ? (
        <ul className="history-list" data-testid="history-fixes">
          {fixes.map((item) =>
            item.kind === 'fix' ? (
              <FixItem key={item.line.id} f={item.line} />
            ) : (
              <li key={`ports-${item.at}`} className="history-fold">
                <details>
                  <summary>
                    <time dateTime={item.at}>{when(item.at)}</time>{' '}
                    {item.lines.length} port fixes
                  </summary>
                  <ul className="history-list">
                    {item.lines.map((f) => (
                      <FixItem key={f.id} f={f} />
                    ))}
                  </ul>
                </details>
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className="muted">No direct fixes yet.</p>
      )}
      <h3 className="inspector-section section-title">Recorded plans</h3>
      {plans.length ? (
        <ul className="history-list" data-testid="history-plans">
          {plans.map((p) => (
            <li key={p.id}>
              <time dateTime={p.at}>{when(p.at)}</time>
              <span>
                <b>
                  <Name text={p.name} />
                </b>
                <Chip kind="state" className="recorded">
                  Recorded
                </Chip>
              </span>
              <span className="who">
                {p.by} · “{p.note}”
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No recorded plan has changed it.</p>
      )}
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { getChangeLog, recordedPlansFor } from '../../shared/api'
import type { Endpoint } from '../../shared/types'
import './details.css'
import { historyItems, recordedLine, type FixLine } from './model'
import Name from '../../shared/ui/Name'
import Chip from '../../shared/ui/Chip'
import Pieces from '../../shared/ui/Pieces'
import { en } from './strings'

const when = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : ''

/** One fix: what changed, then who and when ("Before accounts" for older ones), then its note. */
function FixItem({ f }: { f: FixLine }) {
  return (
    <li>
      <span>
        {f.port !== undefined && (
          <>
            {en.port}
            <Name text={f.port} />:{' '}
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
      <span className="who" data-testid="history-who">
        <Pieces pieces={f.who} /> · <time dateTime={f.at}>{when(f.at)}</time>
      </span>
      {f.note && <span className="who">“{f.note}”</span>}
    </li>
  )
}

/**
 * An equipment's history: its direct fixes and its ports' fixes (newest first,
 * one list; more than ten port fixes of one moment fold into one row) and the
 * recorded plans that added, moved or removed it, each with who and when (M7).
 */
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
  if (history.isPending) return <p className="muted">{en.loading}</p>
  if (history.isError)
    return (
      <p className="muted" role="alert">
        {en.loadFailed}
        {history.error.message}
      </p>
    )
  const { plans } = history.data
  return (
    <div className="inspector-history" data-testid="history">
      <h3 className="inspector-section section-title">{en.fixes}</h3>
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
                    {en.portFixes(item.lines.length)}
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
        <p className="muted">{en.noFixes}</p>
      )}
      <h3 className="inspector-section section-title">{en.plans}</h3>
      {plans.length ? (
        <ul className="history-list" data-testid="history-plans">
          {plans.map((p) => (
            <li key={p.id}>
              <span>
                <b>
                  <Name text={p.name} />
                </b>
                <Chip kind="state" className="recorded">
                  {en.recorded}
                </Chip>
              </span>
              <span className="who" data-testid="history-who">
                {p.by.length > 0 && (
                  <>
                    <Pieces pieces={p.by} />
                    {' · '}
                  </>
                )}
                <time dateTime={p.at}>{when(p.at)}</time>
              </span>
              {p.note && <span className="who">“{p.note}”</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{en.noPlans}</p>
      )}
      <p className="history-foot">{en.foot}</p>
    </div>
  )
}

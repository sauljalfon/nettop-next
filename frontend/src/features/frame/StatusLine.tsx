import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getHealth } from '../../shared/api'
import { planCheckQuery } from '../planning/planCheck'
import Pieces from '../../shared/ui/Pieces'
import { piecesText } from '../../shared/textPieces'
import Name from '../../shared/ui/Name'
import { statusLog } from './statusLog'
import { serverText } from '../environment/environmentLabel'
import { en as approvalWords } from '../approval/strings'
import './statusline.css'

/**
 * The frame's foot (D57): the last saved message (a click lists the last ten with their
 * times), the open plan with its change count, a stale draft's conflicts, the Installed
 * revision and the server. "Could not refresh" takes the message's place while it lasts.
 * The message takes the free width and is cut with "…"; its whole text is the tooltip (defect 7).
 */
export default function StatusLine({
  plan,
  changes,
  stale,
  revision,
  refreshError,
  onRetry,
}: {
  plan?: {
    id: string
    name: string
    revision: string
    /** M7: the plan part says "Waiting for approval" or "Sent back". */
    approval?: { state: 'requested' | 'sent_back' }
  }
  changes: number
  /** The open draft is on an older Installed. */
  stale: boolean
  revision?: string
  refreshError: boolean
  onRetry: () => void
}) {
  const entries = useSyncExternalStore(
    statusLog.subscribe,
    statusLog.entries,
    statusLog.entries,
  )
  const [listed, setListed] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLElement>(null)
  const listId = useId()
  const last = entries[0]
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => getHealth(signal),
    staleTime: Infinity,
    retry: false,
  })
  // The same query as the Changes drawer's (one check per stale draft); the
  // revisions are in its key, so removing a conflicting change refreshes the count.
  const check = useQuery({
    ...planCheckQuery(plan, revision),
    enabled: !!plan && stale,
  })
  const conflicts =
    plan && stale && check.data ? check.data.result.conflicts.length : undefined
  useEffect(() => {
    if (!listed) return
    const onKey = (e: KeyboardEvent) => {
      // Esc belongs to the list only while focus is in the footer (a dialog opened over it keeps its own).
      if (e.key !== 'Escape' || !root.current?.contains(document.activeElement))
        return
      e.stopPropagation()
      setListed(false)
      button.current?.focus()
    }
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setListed(false)
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('mousedown', onDown)
    }
  }, [listed])
  const server = serverText(health.data)
  return (
    <footer className="status-line" ref={root}>
      <div className="status-message" role="status">
        {refreshError ? (
          <span className="status-bad">
            Could not refresh.{' '}
            <button type="button" className="text-button" onClick={onRetry}>
              Retry
            </button>
          </span>
        ) : last ? (
          <button
            ref={button}
            type="button"
            className={`status-last status-${last.tone}`}
            title={piecesText(last.pieces)}
            aria-expanded={listed}
            aria-controls={listed ? listId : undefined}
            onClick={() => setListed((v) => !v)}
          >
            <Pieces pieces={last.pieces} titled={false} />
          </button>
        ) : null}
      </div>
      {listed && entries.length > 0 && (
        <div
          id={listId}
          className="status-list"
          role="region"
          aria-label="Recent messages"
        >
          <ul>
            {entries.map((e) => (
              <li key={e.at + ':' + entries.indexOf(e)}>
                <time
                  className="status-time"
                  dateTime={new Date(e.at).toISOString()}
                >
                  {new Date(e.at).toLocaleTimeString()}
                </time>
                <span
                  className={e.tone === 'ok' ? undefined : `status-${e.tone}`}
                >
                  <Pieces pieces={e.pieces} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {plan && (
        <>
          <span className="status-item status-plan">
            <span className="status-k">Plan</span> <Name text={plan.name} />
          </span>
          <span className="status-item">
            <span className="status-k">Changes</span> {changes}
          </span>
          {plan.approval && (
            <span
              className={`status-item ${plan.approval.state === 'requested' ? 'status-waiting' : 'status-warn'}`}
              data-testid="status-approval"
            >
              {plan.approval.state === 'requested'
                ? approvalWords.menu.waiting
                : approvalWords.menu.sentBack}
            </span>
          )}
        </>
      )}
      {conflicts !== undefined && (
        <span
          className={`status-item${conflicts > 0 ? ' status-bad' : ''}`}
          data-testid="status-conflicts"
        >
          {conflicts} {conflicts === 1 ? 'conflict' : 'conflicts'}
        </span>
      )}
      {revision && (
        <span className="status-item status-rev">
          <span className="status-k">Installed revision</span>{' '}
          <span className="status-mono">{revision}</span>
        </span>
      )}
      {server && (
        <span className="status-item">
          <span className="status-k">Server</span> {server}
        </span>
      )}
    </footer>
  )
}

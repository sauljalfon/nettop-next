import { useId } from 'react'
import type { Plan } from '../../shared/types'
import Facts from '../../shared/ui/Facts'
import Name from '../../shared/ui/Name'
import FullPage from '../account/FullPage'
import { useCan } from '../account/session'
import { shortWhen } from '../audit/when'
import { changeCount } from '../planning/changeCount'
import { requestedDrafts } from './model'
import { en } from './strings'
import './approval.css'

/**
 * Requested drafts (the Plan menu's page for Editors and Admins, the demo's
 * step 5): who asked, when, how many changes and the note, oldest request
 * first; Open shows the draft's Review page. Other roles read the no-access line.
 */
export default function RequestedDraftsPage({
  plans,
  onBack,
  onOpen,
}: {
  plans: readonly Plan[] | undefined
  onBack: () => void
  /** Opens the draft in Plan with its Review page. */
  onOpen: (planId: string) => void
}) {
  const allowed = useCan('record')
  const list = requestedDrafts(plans ?? [])
  const ids = useId()
  return (
    <FullPage
      page="requests"
      title={en.requests.title}
      back={{ label: en.back, onClick: onBack }}
      refused={allowed ? undefined : en.requests.noAccess}
      facts={
        // A facts strip also for none (D66), never a meta line.
        <Facts
          testId="requests-facts"
          items={[{ value: list.length, label: en.requests.waiting }]}
        />
      }
    >
      {list.length === 0 ? (
        <p className="requests-empty" data-testid="requests-empty">
          {en.requests.empty}
        </p>
      ) : (
        <table className="tbl requests-table" data-testid="requests-table">
          <thead>
            <tr>
              <th scope="col">{en.requests.columns.draft}</th>
              <th scope="col">{en.requests.columns.by}</th>
              <th scope="col">{en.requests.columns.when}</th>
              <th scope="col" className="num">
                {en.requests.columns.changes}
              </th>
              <th scope="col">{en.requests.columns.note}</th>
              <th scope="col">
                <span className="sr-only">{en.requests.open}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => {
              const by = p.requestedBy ?? p.createdBy
              return (
                <tr key={p.id} data-testid="request-row" data-plan-id={p.id}>
                  <td>
                    <strong id={`${ids}-name-${p.id}`}>
                      <Name text={p.name} />
                    </strong>
                  </td>
                  <td>{by && <Name text={by.displayName} />}</td>
                  <td>
                    {p.approval?.requestedAt &&
                      shortWhen(p.approval.requestedAt)}
                  </td>
                  <td className="num">{changeCount(p)}</td>
                  <td className="note" dir="auto">
                    {p.approval?.requestNote || (
                      <span className="faint">{en.requests.noNote}</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn sm primary"
                      id={`${ids}-open-${p.id}`}
                      // "Open" and the name cell: the name stays a piece.
                      aria-labelledby={`${ids}-open-${p.id} ${ids}-name-${p.id}`}
                      onClick={() => onOpen(p.id)}
                    >
                      {en.requests.open}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <p className="requests-foot">{en.requests.foot}</p>
    </FullPage>
  )
}

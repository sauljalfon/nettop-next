import { useSyncExternalStore } from 'react'
import Pieces from '../../shared/ui/Pieces'
import { lastRecorded, recordedCard } from './recorded'
import './approval.css'

/** The demo's recorded card, over Installed's Changes after a record on this page. */
export default function RecordedCard() {
  const last = useSyncExternalStore(
    lastRecorded.subscribe,
    lastRecorded.get,
    lastRecorded.get,
  )
  if (!last) return null
  const card = recordedCard(last.plan, last.revision)
  return (
    <div className="recorded-card" data-testid="recorded-card">
      <span>
        <Pieces pieces={card.title} />
      </span>
      <span className="by">
        <Pieces pieces={card.by} />
      </span>
    </div>
  )
}

import FullPage from '../account/FullPage'
import { useCan } from '../account/session'
import { en } from './strings'

/** Requested drafts (the Plan menu's page for Editors and Admins). A stub: T7 fills it. */
export default function RequestsPage({ onBack }: { onBack: () => void }) {
  const allowed = useCan('record')
  return (
    <FullPage
      page="requests"
      title={en.requests.title}
      back={{ label: en.back, onClick: onBack }}
      refused={allowed ? undefined : en.requests.noAccess}
    />
  )
}

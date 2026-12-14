import FullPage from '../account/FullPage'
import { useCan } from '../account/session'
import { en } from './strings'

/** Audit (the account menu's page for Admins). A stub: T8 fills it. */
export default function AuditPage({ onBack }: { onBack: () => void }) {
  const allowed = useCan('admin')
  return (
    <FullPage
      page="audit"
      title={en.title}
      meta={allowed ? en.lead : undefined}
      back={{ label: en.back, onClick: onBack }}
      refused={allowed ? undefined : en.noAccess}
    />
  )
}

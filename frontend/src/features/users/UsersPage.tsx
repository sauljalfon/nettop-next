import FullPage from '../account/FullPage'
import { useCan } from '../account/session'
import { en } from './strings'

/** Users (the account menu's page for Admins). A stub: T8 fills it. */
export default function UsersPage({ onBack }: { onBack: () => void }) {
  const allowed = useCan('admin')
  return (
    <FullPage
      page="users"
      title={en.title}
      back={{ label: en.back, onClick: onBack }}
      refused={allowed ? undefined : en.noAccess}
    />
  )
}

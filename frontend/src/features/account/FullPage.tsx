import type { ReactNode } from 'react'
import PageHead from '../../shared/ui/PageHead'
import './account.css'

/**
 * One of M7's full pages (Requested drafts, Users, Audit): its head with ← Back,
 * and a body. A role that may not see it reads `refused` (the server's words for
 * it) in place of the body.
 */
export default function FullPage({
  page,
  title,
  meta,
  facts,
  actions,
  back,
  refused,
  children,
}: {
  page: 'requests' | 'users' | 'audit'
  title: string
  meta?: string
  /** The head's facts strip (`Facts`), shown only to a role that may see the page. */
  facts?: ReactNode
  /** The head's actions (Add user), shown only to a role that may see the page. */
  actions?: ReactNode
  back: { label: string; onClick: () => void }
  refused?: string
  children?: ReactNode
}) {
  return (
    <div className="full-page" data-testid={`${page}-page`}>
      <PageHead
        back={{ ...back, opener: `${page}:back` }}
        crumbs={[{ pieces: [{ text: title }] }]}
        title={title}
        meta={meta}
        facts={refused ? undefined : facts}
        actions={refused ? undefined : actions}
      />
      <div className="full-page-body">
        {refused ? (
          <p className="full-page-note" role="status">
            {refused}
          </p>
        ) : (
          children
        )}
      </div>
    </div>
  )
}

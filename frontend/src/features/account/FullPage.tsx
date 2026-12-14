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
  back,
  refused,
  children,
}: {
  page: 'requests' | 'users' | 'audit'
  title: string
  meta?: string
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

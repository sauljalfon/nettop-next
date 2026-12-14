import { Fragment, type ReactNode } from 'react'
import type { TextPiece } from '../textPieces'
import Pieces from './Pieces'
import { PlaceSep } from './PlacePath'
import Icon from './Icon'

export type Crumb = { pieces: TextPiece[]; onClick?: () => void }

/**
 * The one heading of a page: Back and the breadcrumb above, then the title, a
 * facts strip or a meta line, and the page's actions on the right. The last crumb is the current
 * page. Exactly one h1 per page; dock panels keep their own `.dock-head`.
 */
export default function PageHead({
  crumbs,
  back,
  title,
  meta,
  facts,
  aside,
  actions,
  bar,
  testId,
}: {
  crumbs?: Crumb[]
  back?: {
    label: string
    onClick(): void
    disabled?: boolean
    /** The `data-opener` key, so a question it opens can return focus to it. */
    opener?: string
  }
  title: ReactNode
  meta?: ReactNode
  /** The facts strip (`Facts`), on the title's line after the title; the title is then cut at two lines. */
  facts?: ReactNode
  /** On the title's line after the meta, in the room left (it scrolls inside itself, never adds a line). */
  aside?: ReactNode
  actions?: ReactNode
  /** A bar under the title's line (the node's arrange bar, C2). */
  bar?: ReactNode
  testId?: string
}) {
  return (
    <header className="page-head" data-testid={testId}>
      {(back || (crumbs && crumbs.length > 0)) && (
        <nav className="crumbs" aria-label="Breadcrumbs">
          {back && (
            <button
              type="button"
              className="crumb-back"
              disabled={back.disabled}
              data-opener={back.opener}
              onClick={back.onClick}
            >
              <Icon name="back" />
              {back.label}
            </button>
          )}
          {crumbs?.map((c, i) => (
            <Fragment key={i}>
              {i > 0 && <PlaceSep className="crumb-sep" />}
              {i === crumbs.length - 1 ? (
                <strong aria-current="page">
                  <Pieces pieces={c.pieces} />
                </strong>
              ) : c.onClick ? (
                <button
                  type="button"
                  className="crumb-link"
                  onClick={c.onClick}
                >
                  <Pieces pieces={c.pieces} />
                </button>
              ) : (
                <span>
                  <Pieces pieces={c.pieces} />
                </span>
              )}
            </Fragment>
          ))}
        </nav>
      )}
      <div className={facts ? 'page-row has-facts' : 'page-row'}>
        <h1 className={facts ? 'page-title clamp2' : 'page-title'}>{title}</h1>
        {facts}
        {meta && <p className="page-meta">{meta}</p>}
        {aside && <div className="page-aside">{aside}</div>}
        {actions && <div className="page-actions">{actions}</div>}
      </div>
      {bar}
    </header>
  )
}

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getAudit, getUsers } from '../../shared/api'
import type { AuditKind, AuditRow } from '../../shared/types'
import Icon from '../../shared/ui/Icon'
import Name from '../../shared/ui/Name'
import FullPage from '../account/FullPage'
import { sessionWritesIt, useCan } from '../account/session'
import { statusLog } from '../frame/statusLog'
import { download } from '../map/exportRoute'
import { auditCsv, auditFileName } from './csv'
import {
  auditLine,
  auditTitle,
  kindLabel,
  whoText,
  type AuditTarget,
} from './lines'
import {
  auditParams,
  EXPORT_PAGE_SIZE,
  NO_FILTERS,
  type AuditFilters,
} from './query'
import { en } from './strings'
import { ROW, rowWindow } from './table'
import { shortWhen } from './when'
import './audit.css'

/**
 * The filters and the search outlive the page (session only), so an Admin who
 * opens a name and comes back with ← Back or the browser finds the same list.
 */
let kept: { filters: AuditFilters; text: string } = {
  filters: NO_FILTERS,
  text: '',
}

const KINDS = Object.keys(en.kinds) as AuditKind[]
const WHENS = Object.keys(en.whenChoices) as AuditFilters['when'][]
/** The search box waits this long after the last key before it asks. */
const TYPING_MS = 300

/** Every page of the trail that matches, 500 at a time, for Export CSV. */
async function everyMatching(filters: AuditFilters): Promise<AuditRow[]> {
  const now = new Date()
  const rows: AuditRow[] = []
  let before: number | undefined
  do {
    const page = await getAudit(
      auditParams(filters, now, { before, limit: EXPORT_PAGE_SIZE }),
    )
    rows.push(...page.entries)
    before = page.next
  } while (before !== undefined)
  return rows
}

function What({
  row,
  canOpen,
  onOpen,
}: {
  row: AuditRow
  canOpen: (target: AuditTarget) => boolean
  onOpen: (target: AuditTarget) => void
}) {
  return (
    <>
      {auditLine(row).map((p, i) =>
        'text' in p ? (
          p.text
        ) : p.open && canOpen(p.open) ? (
          <button
            key={i}
            type="button"
            className="text-button audit-link"
            onClick={() => onOpen(p.open!)}
          >
            <Name text={p.name} />
          </button>
        ) : (
          <Name key={i} text={p.name} />
        ),
      )}
    </>
  )
}

/**
 * Audit (the account menu's page for Admins): every change, newest first,
 * filtered by Who, What, When and a search; windowed like the Inventory, with
 * Load more by the server's cursor and Export CSV of everything that matches.
 * A name in a What line opens its object.
 */
export default function AuditPage({
  onBack,
  canOpen = () => false,
  onOpen = () => {},
}: {
  onBack: () => void
  /** Whether a name's object can still be opened (it is in the topology, the networks, the models). */
  canOpen?: (target: AuditTarget) => boolean
  onOpen?: (target: AuditTarget) => void
}) {
  const allowed = useCan('admin')
  const [filters, setFilters] = useState<AuditFilters>(kept.filters)
  const [text, setText] = useState(kept.text)
  useEffect(() => {
    kept = { filters, text }
  }, [filters, text])
  const [exporting, setExporting] = useState(false)
  useEffect(() => {
    const timer = setTimeout(
      () => setFilters((f) => (f.q === text ? f : { ...f, q: text })),
      TYPING_MS,
    )
    return () => clearTimeout(timer)
  }, [text])
  const users = useQuery({
    queryKey: ['users'],
    queryFn: ({ signal }) => getUsers(signal),
    enabled: allowed,
  })
  const audit = useInfiniteQuery({
    queryKey: ['audit', filters],
    queryFn: ({ pageParam, signal }) =>
      getAudit(auditParams(filters, new Date(), { before: pageParam }), signal),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => last.next,
    enabled: allowed,
  })
  const rows = audit.data?.pages.flatMap((p) => p.entries) ?? []
  const first = audit.data?.pages[0]

  // The table draws only the rows in view (and a margin), like the Inventory's.
  const box = useRef<HTMLDivElement | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [height, setHeight] = useState(600)
  // A callback ref: the box comes and goes with the rows (a filter that matches
  // nothing), and each new box is measured and observed.
  const observer = useRef<ResizeObserver | null>(null)
  const scrollBox = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect()
    observer.current = null
    box.current = el
    if (!el) return
    const measure = () => setHeight(el.clientHeight || 600)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    observer.current = new ResizeObserver(measure)
    observer.current.observe(el)
  }, [])
  // New filters start at the top.
  useEffect(() => {
    if (box.current) box.current.scrollTop = 0
    setScrollTop(0)
  }, [filters])
  const { from, to } = rowWindow(rows.length, scrollTop, height)

  const set = <K extends keyof AuditFilters>(key: K, value: AuditFilters[K]) =>
    setFilters((f) => ({ ...f, [key]: value }))
  const exportCsv = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const all = await everyMatching(filters)
      download(
        new Blob([auditCsv(all)], { type: 'text/csv;charset=utf-8' }),
        auditFileName(new Date()),
      )
      statusLog.push([{ text: en.exported(all.length) }], 'ok')
    } catch (e) {
      if (!sessionWritesIt(e))
        statusLog.push(
          [{ text: e instanceof Error ? e.message : String(e) }],
          'bad',
        )
    } finally {
      setExporting(false)
    }
  }

  return (
    <FullPage
      page="audit"
      title={en.title}
      meta={allowed ? en.lead : undefined}
      back={{ label: en.back, onClick: onBack }}
      refused={allowed ? undefined : en.noAccess}
    >
      <div className="audit-card">
        <div className="audit-tools" role="search">
          <input
            type="search"
            className="audit-search"
            aria-label={en.searchLabel}
            placeholder={en.search}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <label>
            {en.who}
            <select
              value={filters.who}
              onChange={(e) => set('who', e.target.value)}
            >
              <option value="">{en.everyone}</option>
              {users.data?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayName}
                </option>
              ))}
            </select>
          </label>
          <label>
            {en.what}
            <select
              value={filters.kind}
              onChange={(e) => set('kind', e.target.value as AuditKind | '')}
            >
              <option value="">{en.everyKind}</option>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {en.kinds[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {en.when}
            <select
              value={filters.when}
              onChange={(e) =>
                set('when', e.target.value as AuditFilters['when'])
              }
            >
              {WHENS.map((w) => (
                <option key={w} value={w}>
                  {en.whenChoices[w]}
                </option>
              ))}
            </select>
          </label>
          <span className="audit-count" data-testid="audit-count">
            {first ? en.shown(first.matching, first.total) : ''}
          </span>
          <button
            type="button"
            className="btn"
            disabled={exporting || !first || first.matching === 0}
            onClick={() => void exportCsv()}
          >
            <Icon name="download" />
            {exporting ? en.exporting : en.exportCsv}
          </button>
        </div>
        {audit.isPending ? (
          <p className="full-page-note" role="status">
            {en.loading}
          </p>
        ) : audit.isError ? (
          <p className="full-page-note" role="alert">
            {en.loadFailed}
            {audit.error.message}
          </p>
        ) : rows.length === 0 ? (
          <p className="audit-empty">{en.empty}</p>
        ) : (
          <div
            className="audit-scroll"
            ref={scrollBox}
            role="region"
            tabIndex={0}
            aria-label={en.title}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          >
            <table
              className="tbl audit-table"
              data-testid="audit-table"
              style={{ '--audit-row-h': `${ROW}px` } as CSSProperties}
            >
              <colgroup>
                <col className="audit-col-when" />
                <col className="audit-col-who" />
                <col className="audit-col-kind" />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">{en.columns.when}</th>
                  <th scope="col">{en.columns.who}</th>
                  <th scope="col">{en.columns.kind}</th>
                  <th scope="col">{en.columns.what}</th>
                </tr>
              </thead>
              <tbody>
                {from > 0 && (
                  <tr aria-hidden="true" className="audit-spacer">
                    <td colSpan={4} style={{ height: from * ROW }} />
                  </tr>
                )}
                {rows.slice(from, to).map((row) => (
                  <tr key={row.id} data-testid="audit-row">
                    <td className="audit-when">
                      <time dateTime={row.at}>{shortWhen(row.at)}</time>
                    </td>
                    <td className={row.actor ? undefined : 'audit-server'}>
                      {row.actor ? (
                        <Name text={whoText(row)} className="name-cut" />
                      ) : (
                        whoText(row)
                      )}
                    </td>
                    <td className="audit-kind">{kindLabel(row.kind)}</td>
                    <td className="audit-what" title={auditTitle(row)}>
                      <span className="clamp2">
                        <What row={row} canOpen={canOpen} onOpen={onOpen} />
                      </span>
                    </td>
                  </tr>
                ))}
                {to < rows.length && (
                  <tr aria-hidden="true" className="audit-spacer">
                    <td
                      colSpan={4}
                      style={{ height: (rows.length - to) * ROW }}
                    />
                  </tr>
                )}
              </tbody>
            </table>
            {audit.hasNextPage && (
              <div className="audit-more">
                <button
                  type="button"
                  className="btn"
                  disabled={audit.isFetchingNextPage}
                  onClick={() => void audit.fetchNextPage()}
                >
                  {en.loadMore}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </FullPage>
  )
}

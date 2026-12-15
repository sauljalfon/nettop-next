import type { AuditKind } from '../../shared/types'

/** The Audit page's filters: Who (a user's ID or everyone), What, When, and the search box. */
export interface AuditFilters {
  who: string
  kind: AuditKind | ''
  when: 'today' | 'week' | 'all'
  q: string
}

export const NO_FILTERS: AuditFilters = {
  who: '',
  kind: '',
  when: 'all',
  q: '',
}

/** A page of the list; Export asks the most the API gives at once. */
export const PAGE_SIZE = 100
export const EXPORT_PAGE_SIZE = 500

/**
 * Where When starts, at the browser's local midnight: Today from today's,
 * Last 7 days from the midnight six days before (today and the six before it).
 */
export function sinceOf(
  when: AuditFilters['when'],
  now: Date,
): Date | undefined {
  if (when === 'all') return undefined
  const back = when === 'today' ? 0 : 6
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - back)
}

/** The filters as `GET /api/audit`'s query; `before` is the next page's cursor. */
export function auditParams(
  filters: AuditFilters,
  now: Date,
  page: { before?: number; limit?: number } = {},
): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.who) params.set('who', filters.who)
  if (filters.kind) params.set('kind', filters.kind)
  const since = sinceOf(filters.when, now)
  if (since) params.set('since', since.toISOString().replace(/\.\d+Z$/, 'Z'))
  const q = filters.q.trim()
  if (q) params.set('q', q)
  if (page.before !== undefined) params.set('before', String(page.before))
  params.set('limit', String(page.limit ?? PAGE_SIZE))
  return params
}

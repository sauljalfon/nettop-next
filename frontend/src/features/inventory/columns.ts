export type InventoryList =
  'equipment' | 'ports' | 'cables' | 'racks' | 'problems' | 'work'

export type ColumnKind =
  | 'text'
  | 'mono'
  | 'name'
  | 'network'
  | 'status'
  | 'endpoint'
  | 'equipmentLink'
  /** The Work list's action, drawn as a chip with its icon. */
  | 'chip'
  /** Text with each name apart (Where, Detail): the row's `parts`. */
  | 'pieces'
  /** Site › Node › Rack on one line, cut from its start (D66 R8). */
  | 'place'

export interface Column {
  key: string
  label: string
  width: number
  kind: ColumnKind
  /** The first column is always shown. */
  first?: true
  /** Compared as a number when sorting (the U column). */
  numeric?: true
  /** A unit written after the number (racks: 12U). */
  suffix?: 'U'
  /** Holds several values (Missing, Fits): not sortable or groupable. */
  list?: true
  /** Its width at a page under 1400 px (D66 R8); `width` is the one at 1400 or more. */
  narrow?: number
  /** Takes the spare width of the table (Name, D66 R8). */
  grow?: true
  /** Sorted by these keys in turn, not by its own text (Place: Site, Node, Rack). */
  sortKeys?: readonly string[]
}

const col = (
  key: string,
  label: string,
  width: number,
  kind: ColumnKind = 'text',
  more: Partial<
    Pick<
      Column,
      'first' | 'numeric' | 'suffix' | 'list' | 'narrow' | 'grow' | 'sortKeys'
    >
  > = {},
): Column => ({ key, label, width, kind, ...more })

/** The Place column's pieces, in its sort order. */
export const PLACE_KEYS = ['site', 'node', 'rack'] as const

export const COLUMNS: Record<InventoryList, readonly Column[]> = {
  equipment: [
    // The demo's widths at 1536 and under 1400 (D66 R8); Name takes the rest, at least 200.
    col('name', 'Name', 200, 'name', { first: true, grow: true }),
    col('type', 'Type', 110, 'pieces', { narrow: 96 }),
    col('role', 'Role', 104, 'text', { narrow: 96 }),
    col('net', 'Network', 120, 'network', { narrow: 104 }),
    col('place', 'Place', 300, 'place', {
      narrow: 180,
      sortKeys: PLACE_KEYS,
    }),
    col('site', 'Site', 140, 'name'),
    col('node', 'Node', 150, 'name'),
    col('rack', 'Rack', 70, 'name'),
    col('unit', 'U', 80, 'mono', { numeric: true, narrow: 64 }),
    col('used', 'Ports used', 88, 'mono', { numeric: true, narrow: 80 }),
    col('free', 'Ports free', 88, 'mono', { numeric: true, narrow: 80 }),
    col('manufacturer', 'Manufacturer', 120),
    col('model', 'Model', 130),
    col('serial', 'Serial number', 130, 'mono'),
    col('ip', 'IP address', 120, 'mono'),
    col('status', 'Status', 130, 'status'),
    col('missing', 'Missing', 200, 'text', { list: true }),
  ],
  ports: [
    col('port', 'Port', 120, 'mono', { first: true }),
    col('equipment', 'Equipment', 150, 'equipmentLink'),
    col('side', 'Side', 70),
    col('net', 'Network', 130, 'network'),
    col('type', 'Type', 80),
    col('connector', 'Connector', 90),
    col('speed', 'Speed', 70),
    col('state', 'State', 120, 'status'),
    col('cable', 'Cable', 90, 'mono'),
    col('far', 'Far end', 210, 'endpoint'),
    col('site', 'Site', 140, 'name'),
    col('node', 'Node', 150, 'name'),
  ],
  cables: [
    col('id', 'Cable', 110, 'mono', { first: true }),
    col('a', 'A end', 220, 'endpoint'),
    col('b', 'B end', 220, 'endpoint'),
    col('net', 'Network', 130, 'network'),
    col('label', 'Label', 180),
    col('status', 'Status', 120, 'status'),
  ],
  racks: [
    col('rack', 'Rack', 150, 'name', { first: true }),
    col('site', 'Site', 140, 'name'),
    col('node', 'Node', 150, 'name'),
    col('units', 'Height', 76, 'mono', { numeric: true, suffix: 'U' }),
    col('used', 'Used', 70, 'mono', { numeric: true, suffix: 'U' }),
    col('free', 'Free', 70, 'mono', { numeric: true, suffix: 'U' }),
    col('gap', 'Largest free block', 170, 'mono', { numeric: true }),
    col('count', 'Equipment', 96, 'mono', { numeric: true }),
    col('fits', 'Fits', 150, 'text', { list: true }),
  ],
  problems: [
    col('what', 'Object', 190, 'name', { first: true }),
    col('problem', 'Problem', 220),
    col('detail', 'Detail', 470, 'pieces'),
    col('site', 'Site', 140, 'name'),
    col('node', 'Node', 150, 'name'),
  ],
  work: [
    col('what', 'Object', 250, 'name', { first: true }),
    col('n', 'Step', 64, 'mono', { numeric: true }),
    col('action', 'Action', 110, 'chip'),
    col('where', 'Where', 380, 'pieces'),
    col('detail', 'Detail', 280, 'pieces'),
    col('node', 'Node', 140, 'name'),
  ],
}

type Choices = Record<InventoryList, readonly (readonly [string, string])[]>

export const PILLS: Choices = {
  equipment: [
    ['site', 'Site'],
    ['node', 'Node'],
    ['net', 'Network'],
    ['type', 'Type'],
    ['role', 'Role'],
    ['status', 'Status'],
    ['missing', 'Missing'],
  ],
  ports: [
    ['equipment', 'Equipment'],
    ['site', 'Site'],
    ['node', 'Node'],
    ['net', 'Network'],
    ['connected', 'Connected'],
    ['side', 'Side'],
    ['state', 'State'],
    ['type', 'Type'],
  ],
  cables: [
    ['net', 'Network'],
    ['status', 'Status'],
  ],
  racks: [
    ['site', 'Site'],
    ['node', 'Node'],
    ['fits', 'Fits'],
  ],
  problems: [
    ['problem', 'Problem'],
    ['site', 'Site'],
  ],
  work: [
    ['action', 'Action'],
    ['node', 'Node'],
  ],
}

/** The list has a Network pill: the header's network applies to it (D37). */
export const hasNetworkPill = (list: InventoryList) =>
  PILLS[list].some(([key]) => key === 'net')

export const GROUPS: Choices = {
  equipment: [
    ['site', 'Site'],
    ['node', 'Node'],
    ['net', 'Network'],
    ['type', 'Type'],
    ['role', 'Role'],
    ['status', 'Status'],
  ],
  ports: [
    ['equipment', 'Equipment'],
    ['node', 'Node'],
    ['side', 'Side'],
    ['state', 'State'],
    ['connected', 'Connected'],
  ],
  cables: [
    ['net', 'Network'],
    ['status', 'Status'],
  ],
  racks: [
    ['site', 'Site'],
    ['node', 'Node'],
  ],
  problems: [
    ['problem', 'Problem'],
    ['node', 'Node'],
  ],
  work: [
    ['action', 'Action'],
    ['node', 'Node'],
  ],
}

export const DEFAULT_HIDDEN: Record<InventoryList, readonly string[]> = {
  // Place shows Site, Node and Rack; each can be ticked again in Edit columns.
  equipment: ['site', 'node', 'rack', 'manufacturer', 'ip', 'missing'],
  ports: ['site', 'node'],
  cables: [],
  racks: ['fits'],
  problems: [],
  work: ['node'],
}

export const columnOf = (list: InventoryList, key: string) =>
  COLUMNS[list].find((c) => c.key === key)

/** The columns shown: the first always, the others unless hidden. */
export const visibleColumns = (
  list: InventoryList,
  hidden: ReadonlySet<string>,
) => COLUMNS[list].filter((c) => c.first || !hidden.has(c.key))

/** From this page width the columns take their own widths; under it, their narrow ones. */
export const WIDE_PAGE = 1400

/** The columns with the widths for a page `pageWidth` px wide. */
export const columnsAt = (
  columns: readonly Column[],
  pageWidth: number,
): Column[] =>
  columns.map((c) =>
    pageWidth < WIDE_PAGE && c.narrow !== undefined
      ? { ...c, width: c.narrow }
      : c,
  )

/**
 * The CSV's columns: the ones chosen in Edit columns, with Place written as
 * Site, Node and Rack, three columns as before it (D66 R8), each once.
 */
export function csvColumns(
  list: InventoryList,
  hidden: ReadonlySet<string>,
): Column[] {
  const out: Column[] = []
  const seen = new Set<string>()
  const add = (c: Column | undefined) => {
    if (!c || seen.has(c.key)) return
    seen.add(c.key)
    out.push(c)
  }
  for (const c of visibleColumns(list, hidden))
    if (c.sortKeys) for (const k of c.sortKeys) add(columnOf(list, k))
    else add(c)
  return out
}

const SORT_FIRST: Partial<Record<InventoryList, string>> = {
  ports: 'equipment',
  problems: 'problem',
  work: 'n',
}

export const defaultSort = (list: InventoryList) => ({
  key: SORT_FIRST[list] ?? COLUMNS[list][0].key,
  dir: 1 as 1 | -1,
})

/** A column can be sorted unless it holds several values. */
export const sortable = (list: InventoryList, key: string) =>
  !columnOf(list, key)?.list

/** What a pill, a group or a menu says for an empty value. */
export function emptyText(list: InventoryList, key: string): string {
  if (key === 'side') return 'No side (switch ports)'
  if (key === 'missing') return 'Nothing missing'
  if (key === 'fits') return 'Full'
  const kind = columnOf(list, key)?.kind
  if (kind === 'network') return 'No network'
  if (kind === 'status') return 'Not set'
  return '(empty)'
}

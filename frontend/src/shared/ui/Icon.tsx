import type { ReactNode } from 'react'
import type { Equipment } from '../types'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  Crosshair,
  Download,
  GitBranch,
  GitFork,
  GripVertical,
  Info,
  Layers,
  Lock,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings,
  Star,
  Table2,
  Tag,
  Trash2,
  Undo2,
  Unlink,
  User,
  X,
  type LucideIcon,
} from 'lucide-react'

/*
 * One icon set (D66's identity, call 9): the only file that imports lucide-react.
 * Every icon is 24 px grid, stroke currentColor at 1.75 with round caps and joins,
 * aria-hidden, at 16, 18 or 20 px. General icons are lucide's; the kinds of
 * equipment are our own drawings.
 */

const GENERAL = {
  // the rail
  add: Plus,
  explore: Search,
  details: Info,
  changes: Layers,
  settings: Settings,
  // actions
  close: X,
  back: ArrowLeft,
  previous: ChevronLeft,
  next: ChevronRight,
  undo: Undo2,
  delete: Trash2,
  edit: Pencil,
  more: MoreHorizontal,
  refresh: RefreshCw,
  download: Download,
  columns: Columns3,
  'show-on-map': Crosshair,
  'find-up': GitFork,
  'save-view': Star,
  warning: AlertTriangle,
  // Not in the plan's 24, already on screen before the identity (kept, so no screen loses one).
  expand: ChevronDown,
  check: Check,
  copy: Copy,
  move: ArrowRightLeft,
  disconnect: Unlink,
  label: Tag,
  model: Server,
  plan: GitBranch,
  site: MapPin,
  node: Building2,
  grip: GripVertical,
  inventory: Table2,
  // M7: an action the role or the draft's state keeps off (the demo's lock).
  lock: Lock,
  // the account circle of a guest (Guest Viewer)
  person: User,
} satisfies Record<string, LucideIcon>

/*
 * Our drawings. switch, panel, hdf, rack, bb and agg are the identity demo's (a 20 grid),
 * set on the 24 grid by a scale of 1.2 with the stroke divided back, so they draw
 * at 1.75 like the rest. rack-item, port, cable and work-list are the Inventory's
 * (already on the 24 grid).
 */
const onGrid20 = (d: ReactNode) => (
  <g transform="scale(1.2)" strokeWidth={1.75 / 1.2}>
    {d}
  </g>
)
const DRAWN = {
  switch: onGrid20(
    <>
      <rect x="2.25" y="6.25" width="15.5" height="7.5" rx="1.5" />
      <path d="M5.25 10h1.5M9.25 10h1.5M13.25 10h1.5" />
    </>,
  ),
  panel: onGrid20(
    <>
      <rect x="2.25" y="6.25" width="15.5" height="7.5" rx="1.5" />
      <path d="M5.5 10h.01M8.5 10h.01M11.5 10h.01M14.5 10h.01" />
    </>,
  ),
  hdf: onGrid20(
    <>
      <rect x="3.75" y="2.75" width="12.5" height="14.5" rx="1.5" />
      <path d="M10 2.75v14.5M3.75 10h12.5M6.9 6.4h.01M13.1 6.4h.01M6.9 13.6h.01M13.1 13.6h.01" />
    </>,
  ),
  // The Conceptual view (the identity demo's): three cards and the lines between them.
  conceptual: onGrid20(
    <>
      <rect x="2.5" y="8" width="4" height="4" rx="1" />
      <rect x="13.5" y="3.5" width="4" height="4" rx="1" />
      <rect x="13.5" y="12.5" width="4" height="4" rx="1" />
      <path d="M6.5 10H10M13.5 5.5H10v9h3.5" />
    </>,
  ),
  rack: onGrid20(
    <>
      <rect x="4.75" y="2.75" width="10.5" height="14.5" rx="1.5" />
      <path d="M7.5 6.25h5M7.5 10h5M7.5 13.75h5" />
    </>,
  ),
  // The tree's tiers (D66 identity A, the demo's drawings): a backbone and an AGG.
  bb: onGrid20(
    <>
      <path d="M10 2.75 16.25 6.4v7.2L10 17.25 3.75 13.6V6.4z" />
      <circle cx="10" cy="10" r="2.25" />
    </>,
  ),
  agg: onGrid20(
    <>
      <circle cx="10" cy="4.75" r="1.75" />
      <path d="M10 6.5V10M4.75 16.5v-3.25A3.25 3.25 0 0 1 8 10h4a3.25 3.25 0 0 1 3.25 3.25v3.25M10 10v6.5" />
    </>,
  ),
  // C2's arrange mark (the demo's: four places, one dashed), a 16 grid set on the 24 grid.
  arrange: (
    <g transform="scale(1.5)" strokeWidth={1.75 / 1.5}>
      <rect x="2" y="2" width="5" height="5" rx="1" />
      <rect x="9" y="2" width="5" height="5" rx="1" />
      <rect x="2" y="9" width="5" height="5" rx="1" />
      <rect x="9" y="9" width="5" height="5" rx="1" strokeDasharray="2 1.5" />
    </g>
  ),
  'rack-item': <rect x="2" y="8" width="20" height="8" rx="1.5" />,
  port: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="1.5" />
      <path d="M8 10h8v5H8zM10 15v-2M14 15v-2" />
    </>
  ),
  cable: (
    <>
      <path d="M4 18c5 0 5-12 10-12s3 7 6 7" />
      <circle cx="4" cy="18" r="1.6" />
      <circle cx="20" cy="13" r="1.6" />
    </>
  ),
  'work-list': (
    <>
      <rect x="5" y="4" width="14" height="17" rx="1.5" />
      <path d="M9 4V3h6v1M8.5 10h7M8.5 14h7M8.5 18h4" />
    </>
  ),
}

export type IconName = keyof typeof GENERAL | keyof typeof DRAWN
export const ICON_NAMES = [
  ...Object.keys(GENERAL),
  ...Object.keys(DRAWN),
] as IconName[]

/** The icon of an equipment's kind (switch, panel, HDF, rack item), from the stored kind, never the name. */
export function kindIcon(kind: Equipment['kind']): IconName
export function kindIcon(
  kind: Equipment['kind'] | undefined,
): IconName | undefined
export function kindIcon(
  kind: Equipment['kind'] | undefined,
): IconName | undefined {
  return kind === 'rack_item' ? 'rack-item' : kind
}

const STROKE = 1.75

/** One icon of the set: decorative (aria-hidden); a button that has only an icon carries aria-label and title. */
export default function Icon({
  name,
  size = 16,
  className,
}: {
  name: IconName
  size?: 16 | 18 | 20
  className?: string
}) {
  if (name in GENERAL) {
    const Lucide = GENERAL[name as keyof typeof GENERAL]
    return (
      <Lucide
        aria-hidden="true"
        size={size}
        strokeWidth={STROKE}
        className={className}
      />
    )
  }
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {DRAWN[name as keyof typeof DRAWN]}
    </svg>
  )
}

/** The brand mark (the identity demo's): an n drawn as a patch cable between two jacks. */
export const BrandMark = () => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M5.5 14.5V9a4.5 4.5 0 0 1 9 0v5.5" />
    <g fill="currentColor" stroke="none">
      <circle cx="5.5" cy="15" r="1.6" />
      <circle cx="14.5" cy="15" r="1.6" />
    </g>
  </svg>
)

const status = (inner: ReactNode) => (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16">
    {inner}
  </svg>
)
const ring = (
  <circle
    cx="8"
    cy="8"
    r="6.3"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
  />
)
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }

const SHAPES: Record<string, ReactNode> = {
  ok: status(
    <>
      {ring}
      <path d="M5.2 8.2 7.2 10.1 10.9 6.3" {...line} />
    </>,
  ),
  off: status(
    <>
      {ring}
      <path d="M5 8h6" {...line} />
    </>,
  ),
  hold: status(
    <>
      {ring}
      <path d="M8 4.5V8l2.4 1.6" {...line} strokeLinecap="round" />
    </>,
  ),
  warn: status(
    <>
      <path
        d="M8 1.8 14.6 13.8H1.4Z"
        {...line}
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <path d="M8 6.3v3.4M8 11.6v.1" {...line} strokeLinecap="round" />
    </>,
  ),
  bad: status(
    <>
      <circle cx="8" cy="8" r="6.6" fill="currentColor" />
      <path
        d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8"
        fill="none"
        stroke="var(--surface)"
        strokeWidth="1.6"
      />
    </>,
  ),
}

const SHAPE_OF: Record<string, keyof typeof SHAPES> = {
  active: 'ok',
  available: 'ok',
  inactive: 'off',
  disabled: 'off',
  maintenance: 'hold',
  reserved: 'hold',
  testing: 'warn',
  faulty: 'bad',
}

/** A status shape (the Inventory's status column): the word is always written beside it.
 *  Outside the set's rule: its own 16 grid, 14px, 1.5 strokes and fills. */
export const StatusIcon = ({ status: word }: { status: string }) =>
  SHAPES[SHAPE_OF[word] ?? 'off']

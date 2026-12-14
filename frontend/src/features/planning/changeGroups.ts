import { groupLines, type ChangeGroup, type ChangeLine } from './summary'

/** A group of more lines than this starts folded (Q8), unless a conflict is in it. */
export const FOLD_OVER = 20
/** The find box appears above this many lines (Q8). */
export const FIND_OVER = 30

export const showFind = (lineCount: number) => lineCount > FIND_OVER

/** The find that applies: none while its box is hidden (an Undo can take the list to 30 lines). */
export const activeFind = (lineCount: number, find: string) =>
  showFind(lineCount) ? find : ''

/** One group as the Changes list shows it. */
export interface GroupView {
  group: ChangeGroup
  /** Whether its lines are shown; a folded group still shows its conflict lines. */
  open: boolean
  /** Every line of the group, whatever the find keeps. */
  count: number
  /** The lines the find keeps (conflict lines included); `count` without a find. */
  found: number
  /** How many of its lines have a conflict. */
  conflicts: number
  /** The lines to draw: the found ones when open, only the conflict ones when folded. */
  lines: ChangeLine[]
}

const fold = (s: string) => s.normalize('NFC').toLocaleLowerCase()

/** A line matches when one of its names contains the text (never the words around them). */
function matches(line: ChangeLine, text: string) {
  return line.pieces.some((p) => 'name' in p && fold(p.name).includes(text))
}

/**
 * The Changes list's groups (Q8): a group of more than 20 lines starts folded
 * unless a conflict is in it; `toggled` (the user's Fold / Unfold, by group)
 * wins over that. `sizes` keeps whether each group had more than 20 lines when
 * first seen, so a group never folds itself when its 21st line is added (nor
 * opens on an Undo to 20); the list keeps it for as long as it shows. A find keeps only the lines whose names contain the text,
 * drops the groups with none and opens the rest. A line with a conflict always
 * shows, folded or not, found or not.
 */
export function groupState(
  lines: readonly ChangeLine[],
  find: string,
  conflicts: ReadonlySet<string>,
  toggled: ReadonlyMap<ChangeGroup, boolean> = new Map(),
  sizes: Map<ChangeGroup, boolean> = new Map(),
): GroupView[] {
  const text = fold(find.trim())
  const out: GroupView[] = []
  for (const { group, lines: all } of groupLines(lines)) {
    const marked = all.filter((l) => conflicts.has(l.key))
    const found = text
      ? all.filter((l) => conflicts.has(l.key) || matches(l, text))
      : all
    if (text && found.length === 0) continue
    if (!sizes.has(group)) sizes.set(group, all.length > FOLD_OVER)
    const start = text ? true : !sizes.get(group) || marked.length > 0
    const open = toggled.get(group) ?? start
    out.push({
      group,
      open,
      count: all.length,
      found: found.length,
      conflicts: marked.length,
      lines: open ? found : marked,
    })
  }
  return out
}

/** The one button over the groups: Fold all while any is open, else Unfold all. */
export const foldAllLabel = (groups: readonly GroupView[]) =>
  groups.some((g) => g.open) ? 'Fold all' : 'Unfold all'

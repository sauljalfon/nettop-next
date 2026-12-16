import type { Plan, Session } from '../../shared/types'
import { whyNot } from '../account/why'
import { allowedOf } from '../approval/allowed'

/** The first sentence wherever Installed is shown and a change is asked for. */
const READ_ONLY = 'Installed is read-only.'

/** The one hint (M5d part 7, a): also the words of a tooltip or menu hint. */
export const READ_ONLY_HINT = `${READ_ONLY} Changes are made in a draft.`

/** What the one hint shows: the sentence, and its buttons. */
export interface ReadOnlyHint {
  text: string
  /** Open draft: the newest draft this account may edit (plans come in creation order). */
  openDraft?: string
  /** New draft: the role may make one. */
  newDraft: boolean
}

/**
 * The one "Installed is read-only" hint (D19, M5d part 7 a). A guest or a
 * Viewer reads the role's sentence from `why.ts` and gets no buttons; a
 * Planner, Editor or Admin gets New draft, and Open draft when a draft the
 * server lets them edit exists.
 */
export function readOnlyHint(
  session: Session | 'guest' | undefined,
  plans: readonly Plan[] = [],
): ReadOnlyHint {
  const why = whyNot(session, 'plan')
  if (why) return { text: `${READ_ONLY} ${why}`, newDraft: false }
  const mine = plans.filter((p) => p.status === 'draft' && allowedOf(p).edit)
  const newest = mine.at(-1)
  return newest
    ? { text: READ_ONLY_HINT, openDraft: newest.id, newDraft: true }
    : { text: READ_ONLY_HINT, newDraft: true }
}

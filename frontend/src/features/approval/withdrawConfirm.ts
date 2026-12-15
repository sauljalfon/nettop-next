import type { Plan } from '../../shared/types'

/**
 * An edit of a draft that waits for approval withdraws the request (the
 * server does it in the same step). Its owner is asked first: only when the
 * draft is requested and the server says this user may withdraw it.
 */
export const needsWithdraw = (plan: Plan) =>
  plan.approval?.state === 'requested' && !!plan.allowed?.withdraw

export interface WithdrawAsk {
  plan: Plan
}

/**
 * The one "Edit {draft}?" question (`WithdrawEditConfirm` draws it). `ask`
 * answers true for Edit and withdraw, false for Keep waiting. A yes holds for
 * that draft revision, so the steps of one edit ask once.
 */
export function createWithdrawConfirm() {
  let open: (WithdrawAsk & { resolve: (yes: boolean) => void }) | undefined
  const confirmed = new Set<string>()
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())
  const revisionKey = (p: Plan) => `${p.id}@${p.revision}`
  return {
    get: (): WithdrawAsk | undefined => open,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    ask(plan: Plan): Promise<boolean> {
      if (confirmed.has(revisionKey(plan))) return Promise.resolve(true)
      open?.resolve(false)
      return new Promise<boolean>((resolve) => {
        open = {
          plan,
          resolve: (yes) => {
            if (yes) confirmed.add(revisionKey(plan))
            resolve(yes)
          },
        }
        emit()
      })
    },
    answer(yes: boolean) {
      const asked = open
      open = undefined
      asked?.resolve(yes)
      emit()
    },
    /** Sign-out: an open ask is answered no, and no choice is kept for the next account. */
    reset() {
      const asked = open
      open = undefined
      asked?.resolve(false)
      confirmed.clear()
      emit()
    },
  }
}

export const withdrawConfirm = createWithdrawConfirm()

/** An edit the user called off at "Edit {draft}?": nothing was sent, nothing to say. */
export class EditKept extends Error {
  constructor() {
    super('')
    this.name = 'EditKept'
  }
}

/** Asks before an edit of one's own requested draft; throws `EditKept` on Keep waiting. */
export async function confirmEdit(
  plan: Plan,
  store = withdrawConfirm,
): Promise<void> {
  if (needsWithdraw(plan) && !(await store.ask(plan))) throw new EditKept()
}

/**
 * Review opened from Changes' Send back… (an Editor on a requested draft):
 * the page starts on its Send back form. Asked once, taken once.
 */
const asked = new Set<string>()

export const reviewStart = {
  sendBack(planId: string) {
    asked.add(planId)
  },
  /** Whether Review of this draft starts on Send back; forgets the ask. */
  take(planId: string): boolean {
    return asked.delete(planId)
  },
  /** Sign-out: nothing asked is kept for the next account. */
  reset() {
    asked.clear()
  },
}

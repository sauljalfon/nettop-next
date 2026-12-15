import type { Plan, Session } from '../../shared/types'
import type { TextPiece } from '../../shared/textPieces'
import { sentBackSince } from './model'

/**
 * At a sign-in (the session's `onSignedIn`): "Sent back by {name}: {draft}"
 * in the status line, warn, one per own draft sent back since the previous
 * sign-in. A failed read of the plans says nothing (the frame reads them again).
 */
export async function announceSentBack(
  session: Session,
  getPlans: () => Promise<Plan[]>,
  push: (pieces: readonly TextPiece[], tone: 'warn') => void,
): Promise<void> {
  let plans: Plan[]
  try {
    plans = await getPlans()
  } catch {
    return
  }
  for (const line of sentBackSince(
    plans,
    session.user,
    session.previousSignInAt,
  ))
    push(line, 'warn')
}

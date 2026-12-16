import { createContext } from 'react'
import type { Plan } from '../../shared/types'

/** What the one "Installed is read-only" hint can ask of the app (M5d part 7 a). */
export const ReadOnlyActions = createContext<{
  /** The plans, in creation order; absent until they load. */
  plans?: readonly Plan[]
  /** Opens this draft in Plan view; absent: no Open draft. */
  openDraft?: (id: string) => void
  /** Opens Changes and its New draft form; absent: no New draft. */
  newDraft?: () => void
}>({})

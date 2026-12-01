import { createContext } from 'react'

/** What a cable card can ask of the app that holds it (D52). */
export const CableActions = createContext<{
  /** Opens Inventory's Cables list with only this cable; absent: the card has no Go to cable. */
  goToCable?: (linkId: string) => void
}>({})

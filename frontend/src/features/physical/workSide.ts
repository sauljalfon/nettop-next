/**
 * The work area's side column on demand (the owner, 2026-12-14): at the rack
 * level, in the narrow layout (`physical.css`'s `@container equipment-area
 * (max-width: 1080px)`), the face takes the room; Connects to folds into a
 * button and the selected jack's card opens over the face, so the path card
 * stays in the window (D50, D61 Q1). The equipment page keeps D50's column
 * under the face (its page scrolls).
 */

/** The container width (px, inclusive) under which the side column leaves the face's side. */
export const NARROW_WORK_PX = 1080

/** On demand: asked for (the rack level) and the work area's container is narrow. */
export const sideOnDemand = (
  enabled: boolean,
  containerWidth: number | undefined,
): boolean =>
  enabled && containerWidth !== undefined && containerWidth <= NARROW_WORK_PX

/** The jack card is shown for the selected jack unless that jack's card was closed. */
export const cardShown = (
  selected: string | undefined,
  closedFor: string | undefined,
): boolean => selected !== undefined && selected !== closedFor

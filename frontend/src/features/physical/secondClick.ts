/** Where and when a click chose a unit of the rack alone. */
export type LastPick = { id: string; x: number; y: number; t: number }

/** The click being handled: its count (`event.detail`), place and time. */
export type ClickAt = { detail: number; x: number; y: number; t: number }

/**
 * Whether a click is the second of a double-click whose first chose `chosenId`:
 * same spot (6px), within 700 ms. It then opens that unit, whatever lies under the
 * pointer now (choosing a unit can move the rack, so another block may be there).
 */
export function opensChosen(
  last: LastPick | null,
  click: ClickAt,
  chosenId: string | null | undefined,
): boolean {
  return (
    click.detail === 2 &&
    last !== null &&
    !!chosenId &&
    last.id === chosenId &&
    click.t - last.t < 700 &&
    Math.hypot(click.x - last.x, click.y - last.y) <= 6
  )
}

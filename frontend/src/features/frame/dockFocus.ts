/**
 * Focus around the dock (ui-spec §1): a rail button that opens a tab moves focus to the
 * dock's heading; closing the dock returns it to that button. Session-only, outside React.
 */
let opener: HTMLElement | null = null
let pending = false

/** A rail button opened a tab: remember it, and ask for the heading to take focus. */
export function openedFromRail(button: HTMLElement) {
  opener = button
  pending = true
}

/** The rail button closed the dock itself: nothing to return to. */
export function forget() {
  opener = null
  pending = false
}

/** Takes the request for the heading's focus, once. */
export function takeFocusRequest(): boolean {
  const was = pending
  pending = false
  return was
}

/** The dock closed by ×, Esc or the like: focus goes back to the rail button that opened it. */
export function returnFocus() {
  const button = opener
  opener = null
  pending = false
  if (button?.isConnected && !(button as HTMLButtonElement).disabled)
    button.focus()
}

/** Like `returnFocus`, after what is closing this very commit has had its say (a closing drawer returns focus to its own opener first). */
export function returnFocusSoon() {
  const button = opener
  opener = null
  pending = false
  setTimeout(() => {
    if (button?.isConnected && !(button as HTMLButtonElement).disabled)
      button.focus()
  }, 0)
}

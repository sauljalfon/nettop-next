/** An element that takes typed text: Esc there belongs to it. */
export const typing = (el: Element | null) =>
  !!el &&
  (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) ||
    (el as HTMLElement).isContentEditable)

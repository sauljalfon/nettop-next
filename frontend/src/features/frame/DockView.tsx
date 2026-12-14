import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  TAB_SUBTITLES,
  dockSession,
  panelTitle,
  tabTitle,
  useDock,
  type DockTab,
} from './dock'
import { typing } from './typing'
import { forget, returnFocus, takeFocusRequest } from './dockFocus'
import './frame.css'
import Icon from '../../shared/ui/Icon'

interface Slots {
  body: HTMLElement | null
  details: HTMLElement | null
}
const SlotsContext = createContext<Slots>({ body: null, details: null })
const SetSlotsContext = createContext<{
  setBody: (el: HTMLElement | null) => void
  setDetails: (el: HTMLElement | null) => void
}>({ setBody: () => {}, setDetails: () => {} })

/** The element the details tab's body is drawn into (Node on the tree); null before the dock mounts. */
export const DockDetailsSlot = createContext<HTMLElement | null>(null)

/** Holds the dock's two slot elements so the features can portal into them. Wrap the frame once. */
export function DockProvider({ children }: { children: ReactNode }) {
  const [body, setBody] = useState<HTMLElement | null>(null)
  const [details, setDetails] = useState<HTMLElement | null>(null)
  const slots = useMemo(() => ({ body, details }), [body, details])
  const setters = useMemo(() => ({ setBody, setDetails }), [])
  return (
    <SetSlotsContext.Provider value={setters}>
      <SlotsContext.Provider value={slots}>
        <DockDetailsSlot.Provider value={details}>
          {children}
        </DockDetailsSlot.Provider>
      </SlotsContext.Provider>
    </SetSlotsContext.Provider>
  )
}

/**
 * Draws its children as the body of that panel, only while it is the open one. The head is
 * the panel's title (`title`, else `panelTitle`) and its one plain line.
 */
export function DockBody({
  tab,
  title,
  subtitle = TAB_SUBTITLES[tab],
  children,
}: {
  tab: DockTab
  title?: ReactNode
  subtitle?: string
  children?: ReactNode
}) {
  const dock = useDock()
  const { body } = useContext(SlotsContext)
  if (!dock.open || dock.tab !== tab || !body) return null
  return createPortal(
    <>
      <div className="dock-head">
        <h2 tabIndex={-1}>{title ?? panelTitle(tab)}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </>,
    body,
  )
}

/**
 * The one dock: a tab row and a body that narrows the page beside it.
 * Always mounted (hidden while closed) so the details slot stays stable.
 */
export default function Dock({
  suppressed = false,
  inert,
}: {
  /** The Trace page has the whole window: the dock is kept (its slots stay) but not drawn. */
  suppressed?: boolean
  /** While a node's racks are arranged (C2): dimmed and out of reach. */
  inert?: boolean
}) {
  const dock = useDock()
  const { setBody, setDetails } = useContext(SetSlotsContext)
  const title = tabTitle(dock, dock.tab)
  const onDetails = dock.tab === 'details'
  const onNode = onDetails && dock.details === 'node'
  const close = useCallback(() => {
    // On Details the feature that shows the kind closes it (the tree clears its selection).
    if (onDetails) dockSession.closeDetails()
    else dockSession.close()
    if (!dockSession.get().open) returnFocus()
  }, [onDetails])
  const aside = useRef<HTMLElement>(null)
  // A rail button opened (or switched) the panel: the heading takes focus.
  useEffect(() => {
    if (!dock.open || suppressed) return
    if (takeFocusRequest())
      aside.current
        ?.querySelector<HTMLElement>(
          '.dock-body:not([hidden]) :is(.dock-head, .hd-head) h2',
        )
        ?.focus()
  }, [dock.open, dock.tab, dock.details, suppressed])
  // Closed any other way: the opener is no longer meaningful.
  useEffect(() => {
    if (!dock.open) forget()
  }, [dock.open])

  useEffect(() => {
    if (!dock.open || suppressed) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (typing(event.target as Element | null)) return
      // An inline confirm or form open in the dock takes the key first.
      if (
        document.querySelector(
          '.dock [role="dialog"], .dock [role="alertdialog"]',
        )
      )
        return
      // The views' own Esc handlers (the tree's, the rack's) must not use it a second time.
      event.preventDefault()
      close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [dock.open, suppressed, close])

  return (
    <aside
      ref={aside}
      className="dock"
      aria-label={title}
      inert={inert || undefined}
      hidden={!dock.open || suppressed}
    >
      <button
        type="button"
        className="x"
        aria-label={`Close ${title}`}
        onClick={close}
      >
        <Icon name="close" size={18} />
      </button>
      <div className="dock-bodies">
        <div className="dock-body" ref={setBody} hidden={onNode} />
        <div
          className="dock-body dock-details"
          ref={setDetails}
          hidden={!onNode}
        />
      </div>
    </aside>
  )
}

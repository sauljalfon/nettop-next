import { useCallback, useRef, useState } from 'react'
import { dockSession, type DockState } from '../features/frame/dock'
import { fromSearch } from '../features/frame/address'
import {
  isAccountPage,
  isPage,
  type AccountPage,
  type MapView,
  type PageView,
} from '../features/map/MapControls'
import { traceSession } from '../features/pathfinding/traceSession'

type BaseView = Exclude<MapView, PageView>

/** The view an address names (the map is Conceptual). */
const baseOf = (view: 'map' | BaseView): BaseView =>
  view === 'map' ? 'conceptual' : view

/** The view shown, and the full pages (Trace, Device models, M7's pages) opened over it and closed with ← Back. */
export function usePages() {
  const [view, setView] = useState<MapView>(() => {
    const first = fromSearch(location.search).view
    return isAccountPage(first) ? first : baseOf(first)
  })
  // The view a full page (Trace, Device models) was opened from: ← Back returns to it, still mounted.
  // A page named by the address opens over the Map.
  const [pageBack, setPageBack] = useState<BaseView>(() => {
    const first = fromSearch(location.search).view
    return isAccountPage(first) ? 'conceptual' : baseOf(first)
  })
  // The Device models page starts on a new model (the library's + New model…).
  const [modelsNew, setModelsNew] = useState(false)
  // The dock as it was when the page opened: ← Back puts it back (the page itself has no dock).
  const dockBefore = useRef<DockState | null>(null)
  const openTracePage = useCallback(
    (before?: DockState) => {
      if (!isPage(view)) {
        setPageBack(view)
        dockBefore.current = before ?? dockSession.get()
      }
      traceSession.setPicture(false)
      dockSession.close()
      setView('trace')
    },
    [view],
  )
  // The Device models page (D51): a full page like the Trace page, from the Add tab or Set model….
  const openModelsPage = useCallback(
    (startNew = false) => {
      if (!isPage(view)) {
        setPageBack(view)
        dockBefore.current = dockSession.get()
      }
      setModelsNew(startNew)
      dockSession.close()
      setView('models')
    },
    [view],
  )
  // M7's pages (Requested drafts, Users, Audit), from the menus or the address;
  // `under` is the view the address puts under the page.
  const openPage = useCallback(
    (page: AccountPage, under?: BaseView) => {
      if (under) setPageBack(under)
      else if (!isPage(view)) {
        setPageBack(view)
        dockBefore.current = dockSession.get()
      }
      dockSession.close()
      setView(page)
    },
    [view],
  )
  const closeTracePage = useCallback(
    (restoreDock = true) => {
      setView(pageBack)
      const before = dockBefore.current
      dockBefore.current = null
      if (restoreDock && before?.open) dockSession.open(before.tab)
    },
    [pageBack],
  )
  return {
    view,
    setView,
    pageBack,
    modelsNew,
    openTracePage,
    openModelsPage,
    openPage,
    closeTracePage,
  }
}

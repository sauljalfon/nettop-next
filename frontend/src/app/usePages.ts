import { useCallback, useEffect, useRef, useState } from 'react'
import type { Context, Plan } from '../shared/types'
import {
  dockSession,
  type DockState,
  type DockTab,
} from '../features/frame/dock'
import { fromSearch } from '../features/frame/address'
import {
  isAddressPage,
  isPage,
  type AccountPage,
  type AddressPage,
  type MapView,
  type PageView,
} from '../features/map/MapControls'
import { traceSession } from '../features/pathfinding/traceSession'

type BaseView = Exclude<MapView, PageView>

/** The view an address names (the map is Conceptual). */
const baseOf = (view: 'map' | BaseView): BaseView =>
  view === 'map' ? 'conceptual' : view

/** The pages the address itself names: M7's pages, Device models and Review (4c, R9). */
const addressPage = (
  view: ReturnType<typeof fromSearch>['view'],
): view is AddressPage | 'review' => isAddressPage(view) || view === 'review'

/** The view shown, and the full pages (Trace, Device models, Review, M7's pages) opened over it and closed with ← Back. */
export function usePages() {
  const [view, setView] = useState<MapView>(() => {
    const first = fromSearch(location.search).view
    return addressPage(first) ? first : baseOf(first)
  })
  // The view a full page (Trace, Device models) was opened from: ← Back returns to it, still mounted.
  // A page named by the address opens over the Map.
  const [pageBack, setPageBack] = useState<BaseView>(() => {
    const first = fromSearch(location.search).view
    return addressPage(first) ? 'conceptual' : baseOf(first)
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
  // Review (4c, R9): a page and a browser step. The dock is not touched (only
  // not drawn while the page shows), so leaving finds Changes open as it was.
  const openReviewPage = useCallback(() => {
    if (!isPage(view)) setPageBack(view)
    setView('review')
  }, [view])
  const closeReviewPage = useCallback(() => setView(pageBack), [pageBack])
  const closeTracePage = useCallback(
    (restoreDock = true) => {
      setView(pageBack)
      const before = dockBefore.current
      dockBefore.current = null
      if (restoreDock && before?.open) dockSession.open(before.tab)
    },
    [pageBack],
  )
  // A rail button: on a page it leaves the page and opens that panel (Changes
  // stays open under Review, so a toggle would close it); elsewhere it toggles.
  const railTo = useCallback(
    (tab: DockTab) => {
      if (!isPage(view)) return dockSession.rail(tab)
      if (view === 'review') setView(pageBack)
      else closeTracePage(false)
      dockSession.open(tab)
    },
    [view, pageBack, closeTracePage],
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
    openReviewPage,
    closeReviewPage,
    railTo,
  }
}

/**
 * Whether Review is shown (4c, R9): the page needs the open draft, stale or not.
 * Entering it (a click, a reload, a link, Forward) opens Changes under the
 * page, so every way out (← Back, the crumb, the browser's Back) finds it.
 * Back in Installed (a record, a switch) or with the draft gone once the plans
 * are known, the page goes.
 */
export function useReview(
  view: MapView,
  {
    context,
    selectedPlan,
    plansLoaded,
    installedLoaded,
  }: {
    context: Context
    selectedPlan: Plan | undefined
    plansLoaded: boolean
    installedLoaded: boolean
  },
  closeReviewPage: () => void,
): boolean {
  const onReview = view === 'review'
  useEffect(() => {
    if (onReview) dockSession.open('changes')
  }, [onReview])
  const gone = context !== 'planned' || (plansLoaded && !selectedPlan)
  useEffect(() => {
    if (onReview && gone) closeReviewPage()
  }, [onReview, gone, closeReviewPage])
  return onReview && !gone && !!selectedPlan && installedLoaded
}

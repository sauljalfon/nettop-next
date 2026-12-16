// First: the stylesheets in their cascade order (styleOrder).
import './styleOrder'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import NewPasswordPage from '../features/account/NewPasswordPage'
import SignInPage from '../features/account/SignInPage'
import { session, useSession, useWhyNot } from '../features/account/session'
import { en as accountWords } from '../features/account/strings'
import Dock, { DockBody, DockProvider } from '../features/frame/DockView'
import { startThemeSync } from '../shared/themeMode'
import Rail, { OPEN_A_PLAN } from '../features/frame/Rail'
import FindHost from '../features/find/FindHost'
import ShortcutsSheet from '../features/frame/ShortcutsSheet'
import { dockSession, useDock } from '../features/frame/dock'
import { forget, openedFromRail } from '../features/frame/dockFocus'
import NetworksDrawer from '../features/networks/NetworksDrawer'
import { isPage } from '../features/map/MapControls'
import { addSession } from '../features/planning/addSession'
import { changeCount } from '../features/planning/changeCount'
import ChangesDrawer from '../features/planning/ChangesDrawer'
import { ReviewHost } from '../features/planning/ReviewPage'
import StaleCard from '../features/planning/StaleCard'
import StatusLine from '../features/frame/StatusLine'
import TabTitle from '../features/frame/TabTitle'
import { statusLog } from '../features/frame/statusLog'
import { useRefreshMark } from '../features/frame/useRefreshMark'
import { tabTitleView } from './headerState'
import StudioHeader from './StudioHeader'
import { useAppAddress } from './useAppAddress'
import { useHeaderNetworks } from './useHeaderNetworks'
import { usePages, useReview } from './usePages'
import { usePlanActions } from './usePlanActions'
import { usePlanData } from './usePlanData'
import Workspace, { type FindHandlers } from './Workspace'
import { addRefusalHook, getPlans } from '../shared/api'
import { refreshesPlans } from '../features/approval/refusals'
import { draftNotes } from '../features/approval/draftNotes'
import { lastRecorded } from '../features/approval/recorded'
import { withdrawConfirm } from '../features/approval/withdrawConfirm'
import { newDraftAsk } from '../features/approval/newDraftAsk'
import { ReadOnlyActions } from '../features/planning/readOnlyActions'
import { reviewStart } from '../features/approval/reviewStart'
import { announceSentBack } from '../features/approval/signInLines'
import WithdrawEditConfirm from '../features/approval/WithdrawEditConfirm'
import {
  arrangeSession,
  useArranging,
} from '../features/physical/arrangeSession'

/**
 * The gate (M7): nobody signed in → the sign-in page in place of the frame (the
 * address is kept, so the frame opens where it was); a new password required →
 * the new-password page; else the frame. A guest (Guest Viewer: the server
 * lets guests read) sees the frame as a Viewer, and the sign-in page only when
 * it asks for it (the circle's Sign in…, Back returns). The session is read at
 * the start and checked in the background every minute.
 */
export default function App() {
  const state = useSession()
  const client = useQueryClient()
  // Auto follows the system, and a theme chosen in another tab reaches this one.
  useEffect(() => startThemeSync(), [])
  useEffect(() => {
    void session.load()
    return session.startCheck()
  }, [])
  // M7 (review focus 7): a refusal for the draft's owner, its approval state or
  // the role means the plans on screen are old: read them again, so the
  // banner, the foot and every plan's `allowed` follow the server.
  useEffect(
    () =>
      addRefusalHook((error, stale) => {
        if (!stale && refreshesPlans(error))
          void client.invalidateQueries({ queryKey: ['plans'] })
        // The Admin's lists are not kept for another role.
        client.removeQueries({ queryKey: ['users'], type: 'inactive' })
        client.removeQueries({ queryKey: ['audit'], type: 'inactive' })
      }),
    [client],
  )
  // M7 T6 (review I2): a role raised or lowered makes every plan's `allowed`
  // old (a Viewer made a Planner would keep the Viewer's locks): read them again.
  useEffect(
    () =>
      session.onRoleChanged(() => {
        void client.invalidateQueries({ queryKey: ['plans'] })
      }),
    [client],
  )
  // M7: a sign-in says which of one's drafts were sent back since the last one.
  useEffect(
    () =>
      session.onSignedIn(
        (s) =>
          void announceSentBack(
            s,
            () => getPlans(),
            (line, tone) => statusLog.push(line, tone),
          ),
      ),
    [],
  )
  // What the last account read is not kept for the next one: on the sign-in
  // page every query but the server's health goes. Between a guest and an
  // account (either way) the frame may stay on screen: the queries are reset
  // and read again, since each plan's `allowed` was the other's.
  const was = useRef(state.state)
  useEffect(() => {
    const before = was.current
    was.current = state.state
    const other = (q: { queryKey: readonly unknown[] }) =>
      q.queryKey[0] !== 'health'
    const swapped =
      (before === 'guest' && state.state === 'signed-in') ||
      (before === 'signed-in' && state.state === 'guest')
    if (state.state === 'signed-out') client.removeQueries({ predicate: other })
    else if (swapped) void client.resetQueries({ predicate: other })
    if (state.state === 'signed-out' || swapped) {
      draftNotes.reset()
      lastRecorded.set(undefined)
      reviewStart.reset()
      withdrawConfirm.reset()
    }
  }, [state.state, client])
  if (state.state === 'loading')
    return (
      <div className="workspace-message" role="status">
        {accountWords.signIn.loading}
      </div>
    )
  if (state.state === 'signed-out')
    return <SignInPage note={state.note} unreachable={state.unreachable} />
  if (state.state === 'guest')
    return state.signingIn ? (
      <SignInPage note={state.note} onBack={() => session.closeSignIn()} />
    ) : (
      <Frame />
    )
  if (state.session.user.mustChangePassword)
    return <NewPasswordPage username={state.session.user.username} />
  return <Frame />
}

/** The frame: header, rail, dock, page, status line, wired from the hooks. */
function Frame() {
  const dock = useDock()
  const refreshing = useRefreshMark()
  // Arranging a node's racks (C2): the rest of the frame is dimmed and inert, its
  // global keys open nothing, and a change of view, plan or place asks first when
  // it would drop unsaved moves.
  const arranging = useArranging()
  const guarded = arrangeSession.leave
  const [findHandlers, setFindHandlers] = useState<FindHandlers | null>(null)
  const {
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
  } = usePages()
  const data = usePlanData()
  const {
    context,
    setPlanID,
    plans,
    installed,
    topology,
    selectedPlan,
    stale,
    selectedID,
    error,
    ready,
  } = data
  const {
    notify,
    refresh,
    fixed,
    saved,
    setMode,
    openPlan,
    createdFromInstalled,
    recorded,
    deleted,
    goTo,
  } = usePlanActions(data, setView)
  const openInspector = useCallback(
    () => dockSession.showDetails('equipment'),
    [],
  )
  const {
    setNetworkChoice,
    networks,
    networkId,
    inventoryList,
    pillNetworks,
    mapNetworkId,
  } = useHeaderNetworks(view, topology.data, installed.data)
  // Add is off with the lock when the role or the open draft says no (M7 T6).
  const addWhy = useWhyNot(
    'plan',
    context === 'planned' ? selectedPlan : undefined,
  )
  useEffect(() => {
    dockSession.setPlanned(context === 'planned')
  }, [context])
  const reviewing = useReview(
    view,
    {
      context,
      selectedPlan,
      plansLoaded: !!plans.data,
      installedLoaded: !!installed.data,
    },
    closeReviewPage,
  )
  useAppAddress({
    data,
    view,
    pageBack,
    setView,
    openPage,
    openModelsPage: () => openModelsPage(),
    mapNetworkId,
    networkId,
    setNetworkChoice,
    inventoryList,
    openPlan,
    setMode,
  })
  // The Plan menu's draft and New draft…, also the read-only hint's buttons.
  const openDraft = (id: string) =>
    guarded(() => {
      addSession.clear()
      if (isPage(view)) closeTracePage(false)
      openPlan(id)
    })
  const newDraft = () =>
    guarded(() => {
      if (isPage(view)) closeTracePage(false)
      dockSession.open('changes')
      newDraftAsk.ask()
    })
  return (
    <DockProvider>
      <ReadOnlyActions.Provider
        value={{ plans: plans.data, openDraft, newDraft }}
      >
        <div
          className={`studio ${context === 'planned' ? 'in-plan' : ''}${arranging ? ' arranging' : ''}`}
        >
          <a
            className="skip-link"
            href="#page"
            onClick={(e) => {
              e.preventDefault()
              document.getElementById('page')?.focus()
            }}
          >
            Skip to the page
          </a>
          <StudioHeader
            view={view}
            onView={(next) => guarded(() => setView(next))}
            networks={networks}
            networkId={networkId}
            mapNetworkId={mapNetworkId}
            pillNetworks={pillNetworks}
            onNetworkChoice={setNetworkChoice}
            context={context}
            onMode={(next) => guarded(() => setMode(next))}
            selectedPlan={selectedPlan}
            plans={plans.data}
            installedRevision={installed.data?.revision}
            onOpenDraft={openDraft}
            onRequested={() => guarded(() => openPage('requests'))}
            onNewDraft={newDraft}
            inert={arranging}
            onSettings={() =>
              guarded(() => {
                if (isPage(view)) closeTracePage(false)
                dockSession.open('settings')
              })
            }
            onAccountPage={(page) => guarded(() => openPage(page))}
            onModels={() => guarded(() => openModelsPage())}
          />
          {refreshing && (
            <div
              className="refresh-bar"
              data-testid="refresh-bar"
              aria-hidden="true"
            />
          )}
          <TabTitle
            snapshot={topology.data}
            view={tabTitleView(view)}
            planName={context === 'planned' ? selectedPlan?.name : undefined}
          />
          <Rail
            inert={arranging}
            open={!isPage(view) && dock.open ? dock.tab : undefined}
            planned={context === 'planned'}
            addWhy={addWhy}
            changes={changeCount(selectedPlan)}
            onChoose={(tab, button, wasOpen) => {
              if (tab === 'add' && (addWhy || context !== 'planned')) {
                statusLog.push([{ text: addWhy ?? OPEN_A_PLAN }], 'bad')
                return
              }
              if (wasOpen) forget()
              else openedFromRail(button)
              // On a page a button leaves the page for that panel.
              railTo(tab)
            }}
          />
          {/* Before the page in the DOM, so Tab goes rail, dock, page; the grid keeps it between them. */}
          <Dock suppressed={isPage(view)} inert={arranging} />
          <main
            id="page"
            tabIndex={-1}
            className={`page-area${reviewing ? ' review-open' : ''}`}
            aria-busy={refreshing}
          >
            {view === 'conceptual' && <h1 className="sr-only">Map</h1>}
            {error && !ready ? (
              <div className="workspace-message" role="alert">
                <h2>Cannot load the workspace</h2>
                <p>{error.message}</p>
                <button className="btn" onClick={() => void refresh()}>
                  Retry
                </button>
              </div>
            ) : !ready ? (
              <div className="workspace-message" role="status">
                Loading infrastructure…
              </div>
            ) : context === 'planned' && !selectedPlan ? (
              <div className="workspace-message">
                Create or select a plan in Changes to begin.
              </div>
            ) : context === 'planned' && selectedPlan && stale ? (
              <StaleCard
                plan={selectedPlan}
                onSaved={saved}
                notify={notify}
                onOpenChanges={() => dockSession.open('changes')}
                onViewInstalled={() => setMode('installed')}
              />
            ) : (
              topology.data && (
                <Workspace
                  onFixed={fixed}
                  notify={notify}
                  onFindHandlers={setFindHandlers}
                  key={`${context}:${selectedID ?? 'installed'}`}
                  snapshot={topology.data}
                  installed={installed.data!}
                  plan={context === 'planned' ? selectedPlan : undefined}
                  onEquipmentAdded={() => dockSession.close()}
                  onSelectEquipment={openInspector}
                  onManageNetworks={() => dockSession.open('networks')}
                  onPlanSaved={saved}
                  onRefresh={refresh}
                  onOpenAdd={() => dockSession.open('add')}
                  onNetworkChange={setNetworkChoice}
                  view={view === 'review' ? pageBack : view}
                  pageBack={pageBack}
                  onViewChange={setView}
                  onOpenPage={openTracePage}
                  onOpenModels={openModelsPage}
                  modelsNew={modelsNew}
                  onBack={() => closeTracePage()}
                  networkId={networkId}
                  plans={plans.data}
                  onOpenPlan={(id) => {
                    const plan = plans.data?.find((p) => p.id === id)
                    if (!plan) return
                    closeTracePage(false)
                    // A recorded plan is read in Installed's Changes; a draft opens in Plan.
                    if (plan.status === 'recorded') {
                      setMode('installed')
                      dockSession.open('changes')
                    } else openPlan(id)
                  }}
                  onOpenRequested={(id) => {
                    // Requested drafts' Open: the draft in Plan, on its Review page.
                    addSession.clear()
                    openPlan(id)
                    openReviewPage()
                  }}
                />
              )
            )}
            {reviewing && selectedPlan && (
              <ReviewHost
                key={selectedPlan.id}
                plan={selectedPlan}
                installed={installed.data!}
                drawn={!stale ? topology.data : undefined}
                stale={stale}
                onBack={closeReviewPage}
                onSentBack={() => {
                  // Sent back (M7): the Editor goes on with Requested drafts.
                  setMode('installed')
                  openPage('requests')
                }}
                onRecorded={recorded}
                onSaved={saved}
                onGo={goTo}
                notify={notify}
              />
            )}
          </main>
          {installed.data && plans.data && (
            <DockBody tab="changes">
              <ChangesDrawer
                context={context}
                plans={plans.data}
                installed={installed.data}
                drawn={
                  context === 'planned' && !stale ? topology.data : undefined
                }
                selected={selectedPlan}
                onSelectPlan={(id) => {
                  addSession.clear()
                  setPlanID(id)
                }}
                onOpenPlan={openPlan}
                onCreated={createdFromInstalled}
                onSaved={saved}
                onReview={(sendBack) => {
                  if (sendBack && selectedPlan)
                    reviewStart.sendBack(selectedPlan.id)
                  openReviewPage()
                }}
                onDeleted={deleted}
                onGo={goTo}
                notify={notify}
              />
            </DockBody>
          )}
          {topology.data && (
            <DockBody tab="networks">
              <NetworksDrawer
                snapshot={topology.data}
                onChanged={async (message) => {
                  await refresh()
                  notify(message)
                }}
              />
            </DockBody>
          )}
          <ShortcutsSheet disabled={arranging} />
          <WithdrawEditConfirm />
          <FindHost
            disabled={arranging}
            items={findHandlers?.items}
            loading={!installed.data || !plans.data}
            onOpen={
              findHandlers
                ? (row) => guarded(() => findHandlers.open(row))
                : undefined
            }
            onShowOnMap={
              findHandlers
                ? (id) => guarded(() => findHandlers.showOnMap(id))
                : undefined
            }
          />
          <StatusLine
            plan={context === 'planned' ? selectedPlan : undefined}
            changes={changeCount(selectedPlan)}
            stale={context === 'planned' && stale}
            revision={installed.data?.revision}
            refreshError={!!error && ready}
            onRetry={() => void refresh()}
          />
        </div>
      </ReadOnlyActions.Provider>
    </DockProvider>
  )
}

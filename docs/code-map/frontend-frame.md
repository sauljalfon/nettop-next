# frontend-frame

The frontend shell and frame: `src/app/App.tsx`, `features/frame/` (rail, dock, status line, address bar) and `features/find/`.

`src/app/` is the shell, one job per file; put new UI in feature-scoped folders under `src/features/`, not here.
- `App.tsx`: the frame (skip link, header, rail, dock, page, Changes and Networks panels, Find, status line) wired from the hooks below.
- `styleOrder.ts`: every stylesheet in its cascade order, imported first by App, so the lazy views' styles stay in the main stylesheet in the same order (`styleOrder.test` fails when one is left out).
- `usePages.ts`: the view and the full pages (Trace, Device models) opened over it and closed with ← Back.
- `usePlanData.ts`: Installed or Plan view, the open draft and the queries (plans, Installed, the drawn topology); pure `planState` (`pickPlan`, `workspaceReady`, `loadError`, `canEditDraft`).
- `usePlanActions.ts`: saved, recorded, deleted, a draft gone elsewhere, Installed/Plan switch, refetch, Go to, and their status-line messages.
- `useHeaderNetworks.ts`: the header's network (pure `headerState`: `chosenNetwork`, `tabTitleView`), the map's own, the Inventory pill's count.
- `useAppAddress.ts`: the address bar's wiring to `useAddress`; pure `appAddress` (`buildAddress`).
- `StudioHeader.tsx`: the 44px header (brand, view switch, network, Find's box, Installed | Plan).
- `Workspace.tsx`: one context's topology drawn: the view, the full pages, the route chip, the error toasts; `FindHandlers` for App's Find.
- `useWorkspaceTrace.ts`: the trace mutation, the chosen route and the rerun on a new revision.
- `usePlanEdit.ts`: the open draft's edits (`edit`, a move) and `canEdit`.
- `useWorkspaceOpeners.ts`: where each click goes (a place, a view, the inspector card, a trace, Find's results).
- `WorkspaceDock.tsx`: the Workspace's dock panels (Add, Explore, History, Details, Settings).
- `lazyViews.tsx`: Physical, the Inventory, the Trace page and Device models load on first use; the view the address names is fetched at start and all four when the browser is idle.
- `lazyView.tsx`: `LazyView` (an empty box of the view's size while loading, behind `features/frame/ViewBoundary`: "Cannot show this view", Reload; the raw error goes to the console), `retryOnce` (one shared load, a failure tried again once, then forgotten) and `retryableLazy` (after a failed import the next mount imports again).

`features/explore/Explorer.tsx` is the dock's Explore panel (search box, the site → node → rack → equipment tree, the Ports and Cables hits).

`features/frame/` is the frame (D43, D52, D57): rail | dock | page over a status line, a 44px header (with Find anything's box), the rail on the left (`Rail`: Add, Explore, Details, Changes, and Settings at its foot, captions, a vertical toolbar with roving focus; the only switcher, the dock has no tab row) and one dock between the rail and the page that narrows the page and never covers it; pure `dock` (`dockSession`: the open panel; Details shows the tree's node or the equipment, whichever was chosen last (`details`, `have`); `RAIL`, `RAIL_FOOT`, `panelTitle`, `forContext`, `hideDetails`) and thin `DockView` (before the page in the DOM; its head is the panel's title; `dockFocus`: a rail button focuses the dock's heading and closing returns focus to it; what the tree shows is portalled into the details slot, so the state stays in the feature), `useDetailsTab` (a `history` panel while an equipment's history is open; Networks and History have no rail button); `statusLog` and `StatusLine` (saved messages, the last ten on a click, the plan, its changes, a stale draft's conflicts from the shared `planCheck` query, the revision, the server; `notify` writes here, there is no toast), `pageTitle`/`TabTitle`, `useRefreshMark`, `ShortcutsSheet` (`SHORTCUTS`, the one source of the keys list that `?` opens outside a field; `typing` tells a field), App's "Skip to the page" link (visible on focus), and the address bar: pure `address` (`toSearch`, `fromSearch`, `isStep`, `resolveAddress`, `planGate`) with `useAddress` (a change of plan, view or place is a browser step; `physicalSession.restore`). `features/find/` is Find anything (Ctrl K or `/`): pure `findIndex` (`buildFindIndex`, `findAll`), `findSession`, `FindDialog`, `FindHost` (mounted once in App); a result opens in its own place (D57).

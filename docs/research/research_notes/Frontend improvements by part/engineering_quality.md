# Frontend engineering quality (Net-Top Next, `frontend/`, 2026-12-06)

Evidence was collected read-only on branch `networks-c1`. Commands: `npx vite build` and `npx vite build --sourcemap` with the output in a temp folder, then `npx source-map-explorer`, `npx madge --circular`, `npx knip`, `tsc --noEmit` with extra flags, and `npm test`. No project file was changed. Code citations are `frontend/src/...:line`. Command output is quoted as "(build output)", "(knip)" and so on. Each item ends with **Effort** (S = up to half a day, M = 1–3 days, L = more) and **Impact**.

## What are the biggest maintainability and performance risks, with evidence?

### Takeaway
The code is in better health than most apps of its size:
- Domain work lives in pure, unit-tested modules (105 Vitest files, 1,453 tests, 14 s).
- React Flow node components are memoized.
- The PDF and image libraries are already lazy-loaded.
- The Inventory list is windowed.

Six risks stand out:
1. **No code splitting of the app itself.** One 854 kB main chunk (271 kB gzip) holds every feature.
2. **`App.tsx` (1,413 lines) is a God component.** It holds the shell, data fetching, the URL, toasts, every cross-feature action, and an inline `Explorer` feature.
3. **There is no linter at all,** so the Rules of Hooks and effect dependencies are unchecked.
4. **Data fetching is ad hoc.** Query keys are string literals in five files, and a direct fix invalidates the whole 7.7 MB topology.
5. **Export captures likely do not use the app's fonts.** `skipFonts: true`, but the "system fonts only" comment is out of date.
6. **One flaky e2e test (TP-08)** has a plausible timing cause in the test helper.

### Cited Findings

**Build and bundle (measured)**
- `npm run build` warns "Some chunks are larger than 500 kB after minification". The main chunk is `index-*.js` at **853.67 kB (gzip 270.77 kB)**, and the single CSS file is 163.37 kB (gzip 32.90 kB). (build output, Vite 7.3.6)
- The lazy chunks already split off are: `jspdf.es.min` 386 kB, `html2canvas.esm` 201 kB, `index.es` 159 kB (canvg + core-js, an optional jsPDF dependency), `purify.es` 29 kB, and `html-to-image` 12.9 kB. All load only on export, because `await import(...)` is used in `features/map/exportRoute.ts:186,229`, `features/physical/exportSheet.ts:23,34` and `features/inventory/exportLabels.ts:25-26`. (build output; `grep import(`)
- **What is in the main chunk** (source-map-explorer, bytes of minified output):

  | Part | Bytes | Share |
  | --- | --- | --- |
  | App code | 404,477 | 47% |
  | `react-dom` | 211,120 | |
  | `@xyflow/react` + `@xyflow/system` | 80,446 + 45,276 | |
  | d3 modules (selection, transition, zoom, color, interpolate, drag, …) | ≈ 42,000 | |
  | `@tanstack/query-core` | 33,054 | |
  | `react` | 8,719 | |
  | `lucide-react` (tree-shaken; not a problem) | 8,718 | |
  | `zustand` (via React Flow) | 1,435 | |

- **App code by feature, inside the main chunk:**

  | Feature | Bytes |
  | --- | --- |
  | physical | 88,169 |
  | planning | 66,332 |
  | inventory | 64,177 |
  | map | 56,255 |
  | trace | 21,449 |
  | patching | 21,020 |
  | models | 20,714 |
  | app | 16,930 |
  | paths | 11,939 |
  | details | 9,775 |
  | shared | 8,654 |

- The code has no `React.lazy` or `Suspense` anywhere (grep). The views are already mounted only conditionally: `view === 'conceptual' ? <ConceptualMap> : view === 'inventory' ? <InventoryPage> : <PhysicalExplorer>` (`app/App.tsx:1009-1049`), `{onTracePage && <TracePage>}` (`:1136`) and `{onModelsPage && <ModelsPage>}` (`:1154`). That makes them natural split points.
- React's guidance: "`lazy` lets you defer loading component's code until it is rendered for the first time"; declare lazy components at module top level, never inside a component, or state resets; "If the Promise rejects, React will throw the rejection reason for the nearest Error Boundary". — [react.dev lazy](https://react.dev/reference/react/lazy)
- The Vite warning itself names the remedies: "Using dynamic import() to code-split the application" or `build.rollupOptions.output.manualChunks`. (build output)
- `src/` has **no Error Boundary** (grep for `ErrorBoundary` or `componentDidCatch` finds nothing). Today a render error blanks the whole app. Once lazy views exist, a failed chunk load (for example, after a redeploy) would blank it too.

**`App.tsx` and wiring**
- `app/App.tsx` is 1,413 lines, the largest file in `src/`. The next largest are `trace/TracePage.tsx` (928), `inventory/InventoryPage.tsx` (911), `patching/PatchingScreen.tsx` (827) and `physical/SiteCanvas.tsx` (790). (`wc -l`)
- It defines:
  - `App` at line 112. It holds the three topology and plan queries (`:168-195`), the URL sync (`:196-202`), the toast timer (`:203-213`), invalidation (`:214-245`) and the header, rail and dock JSX.
  - `Workspace` at `:561`. It takes 19 props (`:561-580`) and holds about 30 `useCallback`/`useMemo` blocks for cross-feature actions (`:607-946`) and two mutations (trace `:593`, placement `:624`).
  - `Explorer` at `:1195` and `ExplorerTree` at `:1327`, which is a whole feature living in `app/`. CLAUDE.md says "put new UI in feature-scoped folders under `src/features/`, not in `App.tsx`".
- In total App.tsx has 14 `useState` and 8 `useEffect` calls. (grep)
- Dead import: `tsc --noUnusedLocals --noUnusedParameters` reports exactly one error, `src/app/App.tsx(78,1): error TS6133: 'canFindFromDevice' is declared but its value is never read.`
- Circular imports (madge): `features/inventory/rows.ts > problems.ts` and `rows.ts > racks.ts`. There are only these two, both inside one feature.

**Linting**
- `package.json` has `prettier` and no `eslint` (and `node_modules/.bin` has no eslint). Yet `shared/lazy.ts:43` carries `// eslint-disable-next-line react-hooks/exhaustive-deps`. A rule is silenced that nothing runs, so hook-dependency mistakes elsewhere go unchecked.
- React's compiler docs: install `eslint-plugin-react-hooks@latest`; "The compiler rules are available in the `recommended-latest` preset"; "When the ESLint rule reports an error, it means the compiler will skip optimizing that specific component or hook. This is safe". — [react.dev compiler installation](https://react.dev/learn/react-compiler/installation)

**TypeScript strictness**
- `tsconfig.json` has `strict: true`, `skipLibCheck`, target ES2022 and `moduleResolution: Bundler`.
- With extra flags:
  - `--noUnusedLocals --noUnusedParameters`: 1 error (above).
  - `--noImplicitReturns`, `--noFallthroughCasesInSwitch`, `--noImplicitOverride`: about 0–1 errors each. These are essentially free to turn on.
  - `--noUncheckedIndexedAccess`: **737 errors**. A large migration.

**Data fetching (TanStack Query 5.103)**
- Global defaults (`main.tsx`): `retry: 1, staleTime: 30_000, refetchOnWindowFocus: false`.
- Query keys are inline literals spread over files: `['plans']`, `['topology','installed']`, `['topology','planned',id]` (`App.tsx:169-190`), `['history', id]` (`details/HistoryTab.tsx:22`), `['site-layout', siteId]` (`physical/SiteCanvas.tsx:276`), `['uplinks', context, planId, revision, id]` (`paths/useUplinks.ts:31`), `MODELS_KEY` (`models/useSwitchModels.ts:19`) and `['health']` (`environment/EnvironmentBadge.tsx:12`).
- After a direct fix, `fixed` (`App.tsx:222-231`) invalidates `['plans']`, **all of `['topology']`** and all of `['history']`. On campus that means a re-download of the 7.7 MB installed snapshot (1.3 s load in the campus timings, `docs/status.md:73`), plus every cached planned snapshot.
- `['uplinks', …]` is keyed by revision with `staleTime: Infinity` (`useUplinks.ts:31-46`). A direct fix keeps the revision, so after a fix that touches cables or names, the uplink marks can show the old answer. (This is an inference from the code comment "a cached answer is never stale". Whether a direct fix can change an uplink answer needs checking: fixes never touch topology, per CLAUDE.md, so names are the only risk.)
- Structural sharing: "React Query will keep the original reference if *nothing* changed … You can turn it off by setting `structuralSharing: false` globally or on a per-query basis". — [TanStack render optimizations](https://tanstack.com/query/latest/docs/framework/react/guides/render-optimizations). The topology query uses the default (on). Every refetch of the 7.7 MB snapshot (about 51k endpoints and 13k links on campus, `docs/status.md:366`) is deep-compared with the old one. That keeps references stable, which helps `indexSnapshot` and `buildHierarchies` memoization when nothing changed, but costs main-thread time. The docs do not quantify that cost (gap).
- Tracked properties: re-renders happen only for properties that are read, and "If you use object rest destructuring, you will disable this optimization". — [same page](https://tanstack.com/query/latest/docs/framework/react/guides/render-optimizations)
- Query keys "act as dependencies for your query functions". For larger apps the docs point to "Effective React Query Keys" and key factories. — [TanStack query keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys)
- Error handling:
  - Topology, installed and plans errors collapse into one message (`App.tsx:321-325`, rendered at `:435-438`).
  - Placement and trace errors render as toasts (`:985-987`, `:1163-1185`).
  - Site layout uses an optimistic update with rollback (`SiteCanvas.tsx:281-320`), which follows the TanStack pattern.
  - `shared/api.ts` throws a typed `APIError` (`:44`, `:191`, …).

**React Flow at campus scale**
- What is already right:
  - `nodeTypes` and `edgeTypes` are module constants (`map/HierarchyCanvas.tsx:109-115`, `physical/SiteCanvas.tsx:238-239`).
  - Every custom node is `memo` (`FrameCard.tsx:14`, `TierCard.tsx:36`, `HierarchyNodeCard.tsx:61`, `SiteCanvas.tsx:100`, `HierarchyCanvas.tsx:61`).
  - No component reads `useNodes` or `useEdges` (grep).
- The tree is a collapsed tree by design: 16 groups and 58 node cards for Network A (`docs/status.md:74`).
- React Flow's guidance:
  - Memoize custom nodes and edges or declare them outside the component.
  - Wrap callbacks in `useCallback`.
  - Avoid reading the full `nodes`/`edges` arrays in components.
  - "Collapse large node trees".
  - Simplify styles ("animations, shadows, or gradients").
  - The page also says React Flow 13 is compiled with the React Compiler.
  - — [reactflow.dev performance](https://reactflow.dev/learn/advanced-use/performance)
- `onlyRenderVisibleElements` defaults to `false` and "might improve performance when you have a large number of nodes and edges but also adds an overhead". — [ReactFlow API](https://reactflow.dev/api-reference/react-flow). Neither canvas sets it (grep).
- The installed version is `@xyflow/react` 12.12.0. The reactflow.dev homepage advertises "React Flow 13 is here" with changelogs 13.0.0–13.0.3. — [reactflow.dev](https://reactflow.dev/). I did not read the 13.0 migration notes (gap).
- One inline `onInit` arrow is passed to `<ReactFlow>` (`HierarchyCanvas.tsx:502-509`). It is cheap but against the "memoize callbacks" guidance.
- Campus timings (dev server, development machine; `docs/status.md:69-101`):

  | Step | Time |
  | --- | --- |
  | First tree draw, fitted | 3.2–4.2 s (about 1 s on the production build) |
  | Building the hierarchy | about 25 ms |
  | Drawing it | about 0.3 s |
  | Show on map to lit | 2.3–2.8 s |
  | Explore opens | 0.89 s |
  | Open a node's drawer | 0.5 s |
  | Label PDF of 705 pages | **9.5 min** |

- INP: "An INP below or at 200 milliseconds means a page has good responsiveness … above 500 milliseconds means … poor". — [web.dev INP](https://web.dev/articles/inp). Several campus interactions (drawer 0.5 s, Explore 0.89 s, Show on map 2.3–2.8 s) are above 500 ms on the dev server. They are dev-server numbers, so production may differ.

**Rendering cost**
- Snapshot-wide work is computed once per snapshot (`indexSnapshot`, `locationTree`; `App.tsx:646-647`).
- Idle-time lazy lists (`shared/lazy.ts`, `useIdleLazy`) and 150 ms debounce are used.
- Inventory is windowed: at most 33 rows drawn (`docs/status.md:101`).
- React Compiler: "React Compiler automatically optimizes your React application at build time"; "For existing code, we recommend either leaving existing memoization in place … or carefully testing before removing"; it is "now stable". — [react.dev compiler intro](https://react.dev/learn/react-compiler/introduction)
- The Vite setup for `@vitejs/plugin-react` below 6 (the project pins ^5.1.0) is `react({ babel: { plugins: ['babel-plugin-react-compiler'] } })`. — [react.dev compiler installation](https://react.dev/learn/react-compiler/installation)

**Exports and fonts**
- All three capture paths pass `skipFonts: true // the app uses system fonts only`: `map/exportRoute.ts:197`, `physical/exportSheet.ts:31` and `inventory/exportLabels.ts:42`.
- The app now loads IBM Plex Sans, Plex Sans Hebrew and Plex Mono through `@fontsource` (`shared/theme.css:1-5`). The comment is out of date. If html-to-image does not embed the web fonts, PNG and PDF exports likely draw in fallback fonts, which differ from the screen. (Inference: html-to-image renders through an SVG `foreignObject` image, which cannot use page fonts unless they are embedded. Verify with one export.)
- `knip` lists all three `@fontsource/*` packages as "unused dependencies". That is a **false positive**, because they are imported from CSS.
- Labels PDF: one `toCanvas` raster per sheet, then `canvas.toDataURL('image/png')` (`exportLabels.ts:33-52`). That explains the 9.5 min for 705 pages. The raster is there on purpose: the comment says the standard PDF fonts cannot draw Hebrew.

**Testing**
- Vitest: 105 files and 1,453 tests, all passing in 14.05 s. Only **2** are `.test.tsx` component tests; everything else tests pure modules. No `@testing-library` is present. (`npm test`, `find`)
- Playwright: 63 files in `e2e/`, run on 4 or 8 isolated lanes (CLAUDE.md). There are 12 `waitForTimeout` calls, 7 of them in `scale.spec.ts`. (grep)
- TP-08 "fails now and then in the full remote run … Not investigated" (`docs/status.md:529`).
  - The test (`e2e/trace-page.spec.ts:486-510`) clicks a card (`card.click()`, which selects it, and "a selection pans": `HierarchyCanvas.tsx:421` `setViewport(view, { duration: 300 })`), then calls `settledViewport(page)`.
  - `settledViewport` (`e2e/helpers.ts:167-178`) returns as soon as **two consecutive polls** read the same transform. With `expect.poll`'s short first intervals, two samples can both land **before** the 300 ms pan starts (React renders the selection first). The helper then returns the pre-pan viewport, and the later `expect(await settledViewport(page)).toBe(port)` sees the post-pan one. This is a hypothesis from the code, not reproduced.
  - A deterministic fix: the canvas exposes a `data-moving` mark (set on `onMoveStart`, cleared on `onMoveEnd`), and the helper waits for it to be false and for the transform to be stable for at least 2 polls after the click.

**Dead code (knip; check each before deleting)**
- Unused file `src/features/map/campusFixture.ts`.
- `playwright.scale.config.ts` is flagged but is a config entry. False positive.
- 22 unused exports, for example `map/hierarchyLayout.ts` `COLUMN_X, TOP_BOX, FRAME_BOX, NODE_W, CLOSED_H, cardHeight`, `physical/cabinet.ts` `MIN_UNIT_PX…`, `details/model.ts` `EQUIPMENT_STATUSES, PORT_TYPES, …`, `paths/sheet.ts` `shortId`, `trace/RouteChip.tsx` `chipPieces`. Many are constants that are exported only for tests or for clarity.
- 21 unused exported types, including 12 in `shared/types.ts`. Some of these are API-contract mirrors that CLAUDE.md asks to keep in sync with `openapi.yaml`, so leave them.
- "Unresolved imports" in `e2e/scale.spec.ts` and `e2e/trace-page.spec.ts` (`/src/...` paths) are browser-side imports through Vite. Likely false positives.

### Inferences

These are the improvements, ordered from big to small. Impact: H/M/L.

1. **Lazy-load the pages and heavy features** (`React.lazy` at module top level and one `Suspense` with a quiet fallback in `Workspace`).
   - Candidates: `InventoryPage` (≈64 kB plus its CSS), `PhysicalExplorer` (≈88 kB; it also pulls `SiteCanvas`), `TracePage` (≈21 kB), `ModelsPage` (≈21 kB), `PatchingHost`/`PatchingScreen` (≈21 kB), and the planning dock bodies (`ChangesDrawer`, `LibraryItems`).
   - Conceptual stays eager, since it is the default view.
   - Prefetch each chunk on idle with the existing `whenIdle` (`shared/lazy.ts`), so switching views never shows a spinner.
   - Expected result: the main chunk drops from 854 kB to roughly 550–600 kB and the warning goes away. Vite also splits the 163 kB CSS per chunk.
   - Add an **Error Boundary** with a "Reload" message around the lazy views at the same time, because React sends a failed `import()` to the nearest boundary.
   - Source: [react.dev lazy](https://react.dev/reference/react/lazy) and the build warning.
   - Risk: the specs assert `data-*` marks on roots. Those appear one tick later on first open, but Playwright's auto-wait absorbs that.
   - **Effort M, Impact M** for first load (the app runs on a LAN, so the gain is parse and compile time more than download), and H for maintainability of the build signal.
   - Optionally put `react-dom`, `@xyflow/*` and `@tanstack/*` in `manualChunks` vendor chunks, which cache across deploys. **Effort S, Impact L–M.**

2. **Add ESLint with `eslint-plugin-react-hooks` (`recommended-latest`) and `typescript-eslint` recommended,** run as `npm run lint` in the handoff checklist.
   - It turns the silenced `exhaustive-deps` into a real check and is the prerequisite for item 3.
   - Source: [react.dev compiler installation](https://react.dev/learn/react-compiler/installation).
   - This adds a dev dependency and a step to `docs/way-of-work.md`: **needs the owner** (process change, not a locked decision).
   - **Effort S–M** (the first run will report some violations), **Impact H** (maintainability).

3. **Split `App.tsx`.** This is a pure move with no behaviour change, done in small steps under the existing e2e suite:
   - **a.** Move `Explorer` and `ExplorerTree` (`App.tsx:1195-1413`, about 220 lines) to `features/explore/ExplorerTab.tsx`. **S.**
   - **b.** Move the data layer into `app/useWorkspaceData.ts`: the plans, installed and topology queries, `stale`, `refresh`, `fixed` and `saved` (`:167-245`, `:293-325`). **S–M.**
   - **c.** Move Workspace's cross-feature actions (`showOnMap`, `openEquipmentPhysical`, `askDelete`, `goToCable`, … `:681-946`) into a `useWorkspaceActions` hook that returns one stable object. Provide it through one context, as `CableActions` and `hierarchyActions` already do. That removes most of the 19-prop drilling. **M.**
   - **d.** Move the toast into `shared/ui/Toast`. **S.**
   - Also delete the unused `canFindFromDevice` import (`:78`). **S.**
   - Overall: **Effort M, Impact H** (maintainability; App.tsx is the one file every feature change touches).

4. **Centralise query keys and options.** Create one `shared/queries.ts` with `queryOptions` factories (`topologyQuery(context, planId)`, `plansQuery`, `historyQuery(id)`, `siteLayoutQuery`, `uplinksQuery`, `modelsQuery`) so invalidation uses the same factory as the fetch.
   - Make the invalidation after a direct fix narrower: `['topology','installed']`, the open plan's key, and `['history', equipmentId]`. Use `refetchType: 'active'` so cached, unseen planned snapshots are marked stale without re-downloading now.
   - Decide explicitly whether to keep structural sharing on the 7.7 MB topology. Measure one refetch with the React Profiler and a Performance panel trace on campus. If the deep compare is visible (tens of ms or more), set `structuralSharing: false` on that query only and rely on the revision for memo keys.
   - Sources: [TanStack query keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys), [TanStack render optimizations](https://tanstack.com/query/latest/docs/framework/react/guides/render-optimizations).
   - **Effort S–M, Impact M** (correctness of what refetches, and about 1.3 s less network work after each fix on campus).

5. **Fix TP-08 by making "the viewport settled" deterministic.** Add a mark from `onMoveStart`/`onMoveEnd` on the hierarchy surface (it already exposes `data-fitted` and `data-card-positions`), and have `settledViewport` wait for "not moving" before comparing. Audit the 12 `waitForTimeout` calls the same way.
   - Based on the hypothesis above; run TP-08 with `--repeat-each=50` on one lane to confirm, before and after.
   - **Effort S, Impact M** (a green remote run without reruns).

6. **Verify and fix export fonts.** Export one route PNG with a Hebrew name and compare it to the screen. If the fonts differ, drop `skipFonts`, or pass `fontEmbedCSS` once, built a single time from the Plex `@font-face` rules. Then fix the outdated comment in all three files.
   - **Effort S, Impact M** (printed sheets and labels are a user-facing deliverable).

7. **Label PDF speed (9.5 min for 705 pages).**
   - Option A, keep the raster: reuse one canvas, use `toJpeg` at a lower `pixelRatio` for label sheets, and yield between pages with a progress count.
   - Option B, vector: register IBM Plex Sans Hebrew as a jsPDF font (`addFileToVFS`/`addFont`) and draw labels as text. This is far faster and searchable, but Hebrew right-to-left shaping in jsPDF needs a test. (I did not verify jsPDF's RTL support; see Gaps.)
   - **Effort M (A) / L (B), Impact M** (it is rare but blocking for a campus print).

8. **Adopt React Compiler, after item 2,** for the components that remain hand-memoized (about 30 `useCallback` in Workspace alone). React says to leave existing memo in place.
   - Expect small INP gains on dock and selection changes. Measure with the React Profiler on campus: Show on map, open a node's drawer, Explore opens.
   - Source: [react.dev compiler intro](https://react.dev/learn/react-compiler/introduction).
   - New dev dependency: **needs the owner**. **Effort S to enable, M to validate; Impact M** (performance) **and L** (code).

9. **Upgrade to React Flow 13** once its migration notes are read. The performance page says 13 ships compiled with the React Compiler. Keep `onlyRenderVisibleElements` off for the tree: only 58 cards, and the docs warn of overhead. Consider it only for the site screen at 40–50 nodes if measurements show cost.
   - Sources: [reactflow.dev](https://reactflow.dev/), [ReactFlow API](https://reactflow.dev/api-reference/react-flow).
   - **Effort M, Impact L–M.**

10. **Cheap TypeScript strictness.** Turn on `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`, `noFallthroughCasesInSwitch` and `noImplicitOverride`; together they cost about one fix. Do **not** turn on `noUncheckedIndexedAccess` now (737 errors). **Effort S, Impact L–M.**

11. **Component-test layer.** Only 2 of 105 Vitest files render components. Thin components (`DockView`, `PageHead`, `ConnectPopover`, `ValuePicker`) are tested only through Playwright. A few `@testing-library/react` tests in `jsdom`/`happy-dom` would catch prop-wiring regressions in seconds instead of in the 3.5-minute remote run. This adds dev dependencies: **needs the owner**. **Effort M, Impact M.**

12. **Dead code and cycles.**
    - Delete `map/campusFixture.ts` if nothing references it.
    - Prune unused exports that are not API mirrors or test hooks.
    - Break the `inventory/rows ↔ problems/racks` cycles by moving the shared row types to `inventory/rowTypes.ts`.
    - Add `npx knip` as an occasional check (configured to ignore CSS-imported fonts and the e2e `/src` imports).
    - **Effort S, Impact L.**

13. **Error handling consistency.** There is one global topology error string, ad-hoc toasts and no boundary. Together with item 1, add a top-level boundary. Consider `throwOnError` for the topology query, so a failed load renders one "Could not load the topology · Retry" card instead of a bare message. **Effort S, Impact L–M.**

Locked decisions:
- None of the items above changes a domain rule.
- Item 1 must keep "Refetches reconcile by ID and never remount or refit" (CLAUDE.md): wrap only the view switch in `Suspense` so the tree's canvas never suspends after the first load.
- Items 2, 8 and 11 add tooling or dependencies, which are the owner's call.

### Gaps
- I did not run the React Profiler or a Performance trace on campus (no dev server or Playwright, by instruction). The cost of structural sharing on the 7.7 MB snapshot and the split of the 0.5–2.8 s interactions between render and commit are therefore unmeasured. The campus timings in `docs/status.md` are dev-server numbers, not production.
- The main-chunk size after code splitting is estimated from the source-map byte shares, not measured.
- I did not read the React Flow 13.0 changelog or migration notes. The only link between v13 and the React Compiler is the performance page's statement.
- The TP-08 cause is a hypothesis from reading `settledViewport` and the 300 ms pan. It is not reproduced.
- Not verified whether `skipFonts: true` actually changes the export look, or whether jsPDF can shape Hebrew right-to-left text for a vector label PDF.
- The `uplinks` cache after a direct fix (revision unchanged) needs a check of whether any direct fix can change an uplink answer. Names only, per CLAUDE.md "never topology".

## What does current guidance say?

### Takeaway
Primary sources agree with the direction above:
- Split code at route or view level with `lazy` and `Suspense`, behind an Error Boundary.
- Let React Compiler handle memoization, with the hooks ESLint plugin as its guard.
- In React Flow, memoize custom nodes, keep full node arrays out of components and collapse large trees. This app already does all three.
- In TanStack Query, keep keys structured and consider `structuralSharing` and `select` for big payloads.
- Target INP ≤ 200 ms.

### Cited Findings
- `lazy` defers a component's code until its first render. Declare it at module top level. A rejected load throws to the nearest Error Boundary. — [react.dev lazy](https://react.dev/reference/react/lazy)
- React Compiler is "stable and has been tested extensively in production". For existing code, "leaving existing memoization in place". — [react.dev compiler intro](https://react.dev/learn/react-compiler/introduction)
- Compiler lint rules are in `eslint-plugin-react-hooks`' `recommended-latest`. A lint error only makes the compiler skip that component. The plugin-react <6 setup is `react({ babel: { plugins: ['babel-plugin-react-compiler'] } })`. — [react.dev compiler installation](https://react.dev/learn/react-compiler/installation)
- React Flow:
  - "should either be memoized using React.memo or declared outside the parent component".
  - Avoid accessing `nodes`/`edges` in components.
  - "Collapse large node trees".
  - Simplify CSS (shadows, gradients, animations).
  - v13 is compiled with React Compiler.
  - — [reactflow.dev performance](https://reactflow.dev/learn/advanced-use/performance)
- `onlyRenderVisibleElements` defaults to false, "but also adds an overhead". — [ReactFlow API](https://reactflow.dev/api-reference/react-flow)
- Structural sharing can be turned off with `structuralSharing: false` globally or per query; `select` narrows subscriptions; tracked properties are disabled by rest destructuring. — [TanStack render optimizations](https://tanstack.com/query/latest/docs/framework/react/guides/render-optimizations)
- Keys are dependencies; use hierarchical keys and factories for large apps. — [TanStack query keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys)
- INP good ≤ 200 ms, poor > 500 ms (75th percentile). — [web.dev INP](https://web.dev/articles/inp)

### Inferences
- The app already follows most React Flow guidance. Its remaining performance work is **data** (topology size and refetch scope, which M6's scoped APIs address in `docs/roadmap.md:135-145`) and **first-load parse** (code splitting), not canvas tuning.
- The INP budgets that M6 asks to agree on could use web.dev's 200 ms "good" line for interactions such as opening a drawer or a selection, and a separate budget for the first tree draw.

### Gaps
- I did not fetch Vite's own build-options page. The build warning's text is the cited source for `manualChunks` and `chunkSizeWarningLimit`.
- I found no primary source that quantifies the structural-sharing cost for multi-MB payloads.

## Which concrete refactors give the most for least risk?

### Takeaway
In order:
1. Delete the dead import and turn on the free `tsc` flags (S).
2. Make TP-08's settle helper deterministic (S).
3. Move `Explorer` out of `App.tsx` (S).
4. Add `React.lazy` for Inventory, Physical, Trace, Models and Patching, with an Error Boundary and idle prefetch (M). This removes the build warning.
5. Centralise query keys and narrow the invalidation after a direct fix (S–M).
6. Extract `useWorkspaceData` and `useWorkspaceActions` from `App.tsx` (M).
7. Verify export fonts (S).

ESLint with react-hooks, React Compiler and component tests are the next tier, and each needs the owner's OK for new dev dependencies.

### Cited Findings
- The views already mount conditionally (`app/App.tsx:1009-1049`, `:1136`, `:1154`), so lazy boundaries need no restructuring. Source: the code; the lazy pattern is from [react.dev lazy](https://react.dev/reference/react/lazy).
- `canFindFromDevice` is unused (`tsc --noUnusedLocals` output). Four extra strict flags cost about one fix in total.
- The PDF and image libraries are already lazy, so dependency weight there needs no work. `lucide-react` is 8.7 kB tree-shaken. (source-map-explorer)
- The existing 1,453 pure unit tests (14 s) and the lane-isolated Playwright suite (`docs/testing.md`, CLAUDE.md) make pure-move refactors of `App.tsx` low-risk.

### Inferences
- Do the `App.tsx` split as a series of pure moves, one per commit, each with green e2e. Do not combine it with the lazy-loading change, so a regression can be traced to one of them.
- Measure before and after each performance step with the existing `SCALE=1` campus spec, on the **production build** (`vite preview`) as well as the dev server, because the dev-server numbers in status.md overstate module-loading cost (status.md:101).

### Gaps
- The bundle size after splitting, and any INP change, can only be confirmed by running the build and the campus spec after the change.

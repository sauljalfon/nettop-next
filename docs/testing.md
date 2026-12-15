# Testing and verification

How to set up, run and check the project. Every review runs the checks in §3–§4 ([way-of-work.md](way-of-work.md)).

## 1. Environment

- Go 1.26 or compatible version matching `backend/go.mod`.
- Node compatible with the installed Vite version; the baseline README specifies Node 22.12+ or a supported current version.
- npm, Docker, Docker Compose, PostgreSQL from `compose.yaml`.
- Playwright Chromium for browser verification.

Default local ports:

| Service | Port |
| --- | --- |
| Development PostgreSQL | 55432 |
| Go development API | 8080 |
| Vite development UI | 5174 |
| Browser-test API | 18090–18093 (one per lane) |
| Browser-test Vite | 5180–5183 (one per lane) |
| Scale-test API / Vite | 18081 / 5176 |

Use `HTTP_ADDR` and `API_PROXY_TARGET` together when changing development API location. The test server has separate configured ports; check for conflicts before starting it.

## 2. Run it locally

From the repository root:

```sh
docker compose up -d --wait
cp .env.example .env    # once; DATABASE_URL and TEST_DATABASE_URL
```

From `backend/`:

```sh
go run ./cmd/db migrate
go run ./cmd/db seed
go run ./cmd/api
```

**How a new database is started.** `go run ./cmd/db migrate` creates the tables, then `go run ./cmd/db init` creates the empty installed root (no networks, sites or equipment; networks are created in the app). `init` is safe to repeat: on an initialized database it prints "already initialized" and changes nothing. This is the production start. `seed` is for development data only: it loads the fictional fixture, and it is refused by an initialized database (so `init` then `seed` is refused, and `init` after `seed` leaves the seeded data alone). `cmd/api` also needs `APP_ENV` (`dev`, `test` or `prod`); `.env.example` has `APP_ENV=dev`, so add that line to an existing `.env`.

**Run `seed` only on an empty development database.** It refuses to overwrite existing data. An initialized database only needs applicable explicit migrations and the API start. The Go commands, Go database tests, and Playwright read `.env` at the repository root (a variable already set in the environment wins); keep `.env` out of commits. The example password belongs to local Compose development, not production credentials.

From `frontend/`, in another terminal:

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5174`. The seed loads the fictional acceptance fixture (Networks A/B, 14 equipment including 3 rack items, HDF-01/HDF-02, cables A01–B04) with no drafts; §2a is the smoke flow, and the README says how to reset a database seeded before M1. The browser tests use the same acceptance fixture plus one draft named Expansion (`cmd/testserver`).

Do not reset Docker volumes, overwrite recorded inventory, or reseed real data as part of a migration test.

## 2a. Smoke flow (acceptance seed)

With the API and frontend running on a freshly seeded database (the seed creates no drafts):

1. **Open the map.** At http://127.0.0.1:5174 the Conceptual map is the **tree** of Network A, left to right: **BB-01** in the Backbone column; AGG-03 and AGG-08 side by side in one frame, marked "no BB" (no cable from them reaches a BB), with **Building A** (1 switch, "2↑ 1") in the Nodes column, and AGG-15 in a frame of its own with no node; the panel reads "1 BB · 3 AGG · 1 node · 1 switch". Choose **Network B** in the header: no BB, AGG-12 over DR Access. Back on Network A, click **Building A**: it opens in place, lists EDGE-17 ("2 uplinks") and its drawer opens; the card, its frame, AGG-03, AGG-08 and BB-01 are green, the rest dimmed. Click **EDGE-17** in the card: the drawer gives one sentence, its **Way up** (Port 1 › PANEL-A 1 › HDF-01 3C/5 › HDF-02 2B/3 › AGG-03, and the rows to AGG-08 and BB-01), **Depends on it** and **Cables**, with **Inspector**, **Find AGG / BB** and **Show in Physical**. **Esc** clears the selection; the view does not move.
2. **Choose the network.** Choose **Network B** in the header: the tree redraws for Network B and fits once. Switching back restores Network A.
3. **Place names.** Open **Explore** (the rail) and click **Building A**: Physical opens at that node. Return to **Conceptual**; clicking **EDGE-17** in the Explore tree instead selects it on the tree and opens the inspector.
4. **Select HDF-01 and a way up.** Choose **HDF-01** in Explore: Building A opens and lights, and the drawer says how many circuits of Network A run through it and lists EDGE-17 under **Depends on it**. In EDGE-17's drawer, click the **HDF-01 3C/5** chip of the first way up: the route view opens on that jack. Click the **AGG-03** chip: AGG-03 is selected and its drawer opens ("No BB uplink"; EDGE-17 is listed with "another way up").
5. **Inspect HDF-01.** Open the North Sub-main card and click its HDF-01 row: the dock's **Inspector** is a short card ("4 of 96 cabled", where: Main Campus › North Sub-main › Rack SM01 · U4, its way-up sentence) with Open in Physical, Show on map and Open in inventory. **Open in Physical** opens its page; **Edit details** is at the end of the details line, and **⋯** has History and (in a plan) Move to another rack….
6. **Find AGG / BB from a jack.** On HDF-01's page click **3C / 5** and use **Find AGG / BB from here**: the **Trace page** opens on All routes with one route to **AGG-03 · AGG · Network A**. The source network (A) comes from EDGE-17 on the same circuit, not from the panel. For the whole device, select EDGE-17 and use **Find AGG / BB** on its card: three routes, **Port 1 → AGG-03**, **Port 2 → AGG-08**, **Port 3 → BB-01**, each "4 cables", the equipment all three pass outlined in amber; AGG-15 is never a result.
7. **One route and Back.** Choose **AGG-03 · Port 1** in the list (One route): the route end to end and its walk, each row with **Open**. **← Back**: the tree returns as it was, Building A and AGG-03 green, and the route chip "Route: EDGE-17 · Port 1 → AGG-03 · Port 1" at the top; nothing moved.
8. **Trace page tools.** Click the **route chip**: the Trace page opens again. Try − + Fit, ⌘/Ctrl + wheel, **All routes** and **⛶ Picture only** (Esc returns). **← Back**, then the chip's **×**: the trace and the green go.
9. **Export.** On the Trace page, click **PNG** and then **PDF**: `route-EDGE-17-Port-1-AGG-03-Port-1.png` and `.pdf` download under a header (start → end, Find AGG / BB · Network A, Installed · date); the PNG is the drawing, the PDF the drawing and then the walk. The libraries load on the first export.
10. **Passive start.** On HDF-01's page, the rear of **3C / 5** (Front | Rear → Rear) and **Find AGG / BB from here**: one route to **AGG-03 (Network A)**. **HDF-01 · 3C/2** resolves Network B and reaches AGG-12 instead; the two circuits share the subpanel but never connect.
11. **Reset arrangement.** Drag a node card: one save is sent when you drop it, and after a reload it is where you left it. Then use **Reset arrangement** in the map controls and confirm: the default arrangement returns and the saved positions are deleted; open cards, the highlight, the filter and the trace are kept.
12. **Plan and mismatch.** Open Changes & plans, create a named draft, add a switch (the **Network** field starts empty and must be chosen) and cables, and trace the proposed topology. For a mismatch, add a cable from **EDGE-17 Port 4** to **AGG-12 Port 2**: Find AGG / BB from EDGE-17 in the draft still lists three routes and shows AGG-12 under **On another network (not routes)**. Exporting in a plan says "Proposed: <plan name>" in the header. Reload to verify the saved draft; switch to Installed to confirm isolation. Node positions are saved on the server and survive a reload; the zoom, open cards and the selection carry across Installed and Plan within the session but are lost on reload.
13. **Physical, Sites.** Select the **AGG-03** route again, then switch to **Physical**: two site cards, **DR Site** and **Main Campus** ("3 nodes · 5 racks · 8 equipment", Network A, a green "on route · 5 equipment"). The route's results overlay stays; the line under the breadcrumbs says the complete inventory is shown.
14. **A site.** Click **Main Campus**: three node cards (Building A, Main Distribution, North Sub-main) joined by lines with count circles, **3** (Building A to North Sub-main: cable-a02, cable-a06, cable-a10) and **4** (North Sub-main to Main Distribution: cable-a03, cable-a07, cable-a11 and cable-b03). Both lines are green while the AGG-03 route is selected (it uses cable-a02 and cable-a03); without a route the 3 is Network A's color and the 4 is grey, because it mixes Networks A and B. Drag a card: one save is sent when you drop it, and after a reload it is where you left it. Click a **3** or **4** circle for the list of cables with both ends and their racks; **Reset layout** (confirm) puts the default arrangement back.
15. **Node and rack.** Click **Open racks →** on North Sub-main, then **Rack SM01**: a 12U cabinet with HDF-01 as one block over U4–U6, green because the route uses it, and the other units "Available". Use the breadcrumbs (Sites › Main Campus › North Sub-main › Rack SM01) or **Back** to move between levels.
16. **HDF-01.** Click the HDF-01 block: the equipment page shows its rack on the left, the grid (16 blocks A–D × 4 rows, six positions each) in the middle and the endpoint detail on the right. Choose **Rear** and click position **5** of block **3C**: the detail shows the circuit (Network A), the external cable **cable-a02** to PANEL-A 1 rear and its location, and the internal peer (the front side, carrying **cable-a03**). **Switch to front** keeps the position and selects its front side; **Go to peer** opens HDF-02 2B/3 front, whose rear carries **cable-a04** to AGG-03 port 1. **Back** returns to HDF-01 3C/5 front exactly. Position **2** of the same block is Network B's circuit, drawn in its own color beside Network A's 5.
17. **Back to the map.** Click **Conceptual**: the same route is selected, the map is as you left it (the node cards where they were, the selection and its drawer), and the zoom is unchanged. In the inspector, **Show in Physical** on a header, a position row or a hop opens the exact place again.
18. **Networks.** Open the Show network selector and choose **Manage networks…**: the dock's Networks tab lists the networks with their colors and device counts. Rename one in place (Enter saves) or add a network: it takes the next palette color; renaming never changes a color. There is no delete.
19. **Inventory.** Click **Inventory** in the header: Equipment lists 11 records, Ports and positions 600, Cables 16. On Ports, click **+ Filter** and choose Equipment, type `agg` in Find a value, tick AGG-03 and Apply: 24 records, and the pill reads "Equipment: AGG-03". Choose **Network A** in the header: the Network pill follows. **Reset filters** clears both (the header goes back to All networks). **Export to CSV** shows the count and the file name; **Download** saves exactly what is listed. Click a name: the inspector opens and the page narrows. In the inspector, **Open in inventory** lists that equipment's ports. Switch to the Expansion plan: EDGE-18 carries a Proposed chip, and its ⋯ menu offers no Delete… (it is proposed; Undo it in Changes).
20. **More inventory.** **Racks** lists 8 racks: Rack Core 01 has 4U used, 8U free and U9–U12 (4U) as its largest free block. **Problems** shows 7 (switches with no serial number); a row opens its switch. Group Ports by Equipment: AGG-03's group row says "1 used · 23 free". On Equipment select two switches, **Edit details…**, type a model: "What changes" counts them; Cancel. On Cables select two rows and **Print labels…**: the preview shows two labels; **Download PDF** saves `cable-labels-<date>.pdf`. **Save view…** names the list; reload and open it from Saved views. Switch to the Expansion plan: **Work list** shows EDGE-18 added in Rack A03 (step 1), then its cable to AGG-15 (step 2).

HDFs appear as one compact card each. `add_hdf` is available through the API: see `api/openapi.yaml`. Browser tests run on the acceptance fixture plus one test-only draft named Expansion. See [status.md](status.md) for limits.

## 3. Backend checks

With Compose healthy, from `backend/`:

```sh
go test -race ./...     # TEST_DATABASE_URL comes from .env
go vet ./...
```

Database integration tests use unique schemas and drop them afterward. They must not reset the shared development workspace. Without `TEST_DATABASE_URL`, PostgreSQL-specific cases explicitly skip; a green run with skipped DB tests is not equivalent to a verified migration/round trip.

Use targeted red/green package tests during a checkpoint. For example, M1 starts around `internal/topology`, `internal/planning`, persistence, and HTTP contracts; M2 adds `internal/pathfinding` behavior. After relevant checks pass, broaden only for new changes, regressions, or unresolved concerns.

## 4. Frontend checks

From `frontend/`:

```sh
npm test
npm run typecheck
npm run build
npm run format:check
```

`build` includes strict TypeScript checking. Running both separate typecheck and build can be useful while wiring contracts; do not repeatedly broaden checks without a reason.

Browser tests:

```sh
npx playwright install chromium
npm run test:e2e
```

`playwright.config.ts` runs the specs on **lanes**, one per worker (4 by default; `E2E_WORKERS` in `.env` changes it, e.g. `E2E_WORKERS=1` to debug one spec). Each lane is its own test-only Go server and its own Vite pointing at it: the server creates an isolated schema, migrates and seeds it (the acceptance fixture plus the Expansion draft), and drops it on shutdown, so lanes never share data. Worker N uses lane N; **specs import `test` and `expect` from `e2e/fixtures.ts`**, never from `@playwright/test`, because that fixture gives each worker its lane's base URL (`laneURL` is there for a `beforeAll` that makes its own request context). Each lane's test server adds one user per role (`cmd/testserver`): `admin.e2e` (Ada Admin), `editor.e2e` (Eden Editor), `planner.e2e` (Pat Planner) and `viewer.e2e` (Val Viewer), all with `E2E_PASSWORD` from `e2e/fixtures.ts`; the Expansion draft has no owner. A spec that changes a user's password, role or state makes its own user or puts it back in a `finally` (`restorePassword`). Every worker is signed in as `admin.e2e` (M7: the browser and `request` share one session; `pageAs(role)` opens a page as another role, `apiAs` an API context; the test server lets guests read (D69), so `guestPage` opens a page with no session, a guest, and `openSignIn` its circle's Sign in…); since Settings follow the account, `freshSettings` puts that account back on Auto and Pairs before each test, and a screenshot spec sets its theme with `useAccountTheme`. Never sign `admin.e2e` out in a spec; sign out as another role. A file's tests run in order on one lane; files are spread over the lanes. It all runs alongside development. `E2E_API_PORT` and `E2E_WEB_PORT` move the first lane's ports; the default test DSN can be overridden with `TEST_DATABASE_URL`.

**On the test machine.** `npm run test:e2e:remote` (`scripts/e2e-remote.sh`; any Playwright arguments after `--`) copies this working folder, uncommitted changes included and never `.env` or a spreadsheet, to the machine in `E2E_REMOTE` (with `E2E_REMOTE_KEY`), installs packages there when the lock files changed, runs the suite on 8 lanes (`E2E_REMOTE_WORKERS`) and copies `test-results/` back to `frontend/test-results-remote/` when something fails. The machine (16 cores, Ubuntu) has Go and Node under `~/.local/opt`, Playwright's Chromium with its system libraries, and a local PostgreSQL with the same `nettop` test role; it holds no real data and never may. Measured on 2026-11-01, the whole suite (273 tests): about 10 minutes on the Mac one at a time (estimated from about 2 s a test), 6.0–6.4 minutes on the Mac with 4 lanes, **3.3 minutes on the test machine with 8 lanes** (12 lanes: 3.5).

The Playwright config has two projects: `main` (every spec except `*.recording.spec.ts`) and `recording`, which depends on `main` and runs after it, on the same lanes. Recording a plan changes its lane's installed revision and makes every other draft on that lane stale, so specs that record or make drafts stale must be named `*.recording.spec.ts`, build their own drafts, and not depend on each other's order. Recording specs on a lane share its Installed in any order, so one that places equipment in a fixture rack takes a unit Installed leaves free (`freeUnit` in `e2e/plan-api.ts`; units a spec takes by hand in the UI are listed in its `TAKEN_BY_HAND`), and one that needs a stale draft makes it in a rack of its own (`staleDraft`). If a `main` spec fails, `recording` does not run.

`e2e/arranging-racks.spec.ts` (C2-01 to C2-09, arranging racks) saves places on Main Distribution, so its `beforeEach` and `afterEach` clear that node's places through the API; a spec that reads that node's rack order relies on this.

`go run ./cmd/testserver -fixture campus` and `go run ./cmd/db seed -fixture campus` use the generated campus fixture (development only); `SCALE=1 npx playwright test -c playwright.scale.config.ts` runs the opt-in scale spec against it.

**The 4c pictures** (M5d part 4c's review tool; `e2e/shots.ts` and seven opt-in specs: `4c-frame`, `4c-conceptual`, `4c-physical`, `4c-inventory`, `4c-plans` and `4c-pages` on the acceptance data, `4c-he` on data shaped like the owner's: long Hebrew names, a 48-port switch, a 96-position HDF) run with `SHOTS=1 npm run test:e2e:remote -- e2e/4c-<area>.screens.spec.ts`. Each takes its states in both themes at 1536×864 and 1280×720; the remote run clears `frontend/e2e-shots/` on the machine and copies it back here as `e2e-shots/4c/<area>-<state>-<data>-<theme>-<width>.png`, with one index per area. A state that cannot be reached is a MISSING line in the index, not a failing test, so a change that renames a control a 4c spec clicks fixes that spec too. 4c's browser cases: PT-10 (`patching.spec.ts`: both faces fitted at 1280×720, nothing covered), "D43 Enter connects the range" (`range.spec.ts`), EP-30 and EP-31 (`equipment-page.spec.ts`: the ports table), F03b (`physical.spec.ts`: a node's five places fit at 1280×720), C10c (`map.spec.ts`: the dock pan after a remount), INV-35 (`inventory.spec.ts`: Place and the empty columns), "4c-R9 at 1280×720" (`changes.spec.ts`: the Changes foot and Review's Record stay on screen with 40 changes); SCR-06, SCR-14 and AD-10 gained the strip on one line, the focus after Clear and Review's address and focus.

`src/shared/theme.test.ts` is the look's rule test (D33): colours, font sizes under 11px and uppercase transforms are allowed in `theme.css` only (its allowlist of unconverted files is empty), the retired names (`--purple`, `--line`, `--muted`, `--green`, `.button`, `.outline-button`) are gone, and every token has its planned value. It runs with `npm test`.

Frontend unit tests cover the frame's pure modules (the dock, the status log, the page title, the address, Find's index and the shortcuts list), the map (the hierarchy and its marks, its layout, projection and fit, the selection and the drawer's rows, the walks, networks and colors, highlight, the session store, export, center), the dock, the Trace page's model and zoom, the inspector card's lines and the inspector, picker and results helpers, and Physical's rack fill, block lines, half zones, room strip and side column (M5d.4a), and M5d.4b's problem index, other-network dots, the Inventory's facets, selection, disabled reasons and saved views, Changes' groups, plan check, Record's reason and who loses its way up, and the List's outline and tree (`outline`, `TreeList`); the browser specs run on the acceptance fixture plus a test-only Expansion draft. The frame's keyboard items (`?` and its list, the skip link, the node level's buttons) are `shortcuts.spec.ts` (KB-01–KB-04); the opt-in review pictures (`SHOTS=1 npm run test:e2e:remote -- e2e/look.screens.spec.ts`) include the frame in a plan, Settings and Find in both themes (12–14), and Rack A03 with halves at the rack level with a unit chosen and on its equipment page (16–17). M5d.4b's browser cases (SCR-…) are one spec file per screen: `screens-tree.spec.ts` (SCR-01 the tree's head, a kind picked and ‹ ›; SCR-03 a dimmed AGG readable in both themes; SCR-04 the other-network dot; SCR-05 the Key; SCR-06 List: the keys, Enter selecting as a click with the drawer, a pair's AGG rows, the canvas hidden, back to Tree keeping the selection; SCR-07 List kept per browser and following the problem filter), `screens-inventory.spec.ts` (SCR-10–SCR-12 pills, counts, Only and "Select the N shown"; SCR-13 numbers right-aligned; SCR-14 Select all N matching and the rows filters hide; SCR-15 why Delete is off; SCR-16 saved views; SCR-17 the frozen column at 1536×864 and 1280×720), `screens-changes.spec.ts` (SCR-23 a removal's place and who loses its way up; SCR-24 folding and the find box) and `screens-changes.recording.spec.ts` (SCR-20–SCR-22 a stale draft's conflicts on open, Drop, Update draft, why Record is off in Review, and a stale draft whose changes all still fit; SCR-25 the "conflict" mark and the status line's count). Its review pictures: `SHOTS=1 npm run test:e2e:remote -- e2e/screens.screens.spec.ts` (the tree with No BB picked and the Key open, the Inventory with a Site pill and 2 rows ticked, Changes on a draft that removes PANEL-DR; both themes at 1536×864, `e2e-shots/4b-<screen>-<theme>.png`). M4 must deliberately update the physical-view coverage while retaining valid regression coverage.

## 5. Contract and migration verification

- Confirm current OpenAPI matches actual routes, JSON shapes, status codes, and revision handling.
- Add meaningful negative cases: unknown membership, malformed HDF layout, duplicate side identity, occupied cable endpoints, placement collision, stale draft/base revision, and partial-creation rollback.
- Reconnect to PostgreSQL and trace the saved graph, not merely the in-memory object produced by a command.
- Test fresh migration replay and upgrade of populated installed inventory plus saved plans.
- Keep applied migrations immutable; the runner detects changed checksums.
- Preserve endpoint/cable IDs and verify old references after explicit backfill/remapping.

OpenAPI lint can be run when the contract changes:

```sh
npx --yes @redocly/cli lint ../api/openapi.yaml --extends minimal
```

Run that command from `frontend/`. It is an optional fetched CLI, not a runtime application dependency. Do not treat schema lint as a substitute for API behavior tests.

## 6. First complete browser acceptance

Use the real backend acceptance fixture, not mocked route responses:

1. Select Network A and EDGE-17.
2. Discover AGG-03, AGG-08, and BB-01; AGG-15 is not falsely returned.
3. Switch among all results; record that equipment coordinates, viewport, and other available results remain stable.
4. Observe the correct automatic HDF positions and independent manual expansion.
5. Open Physical → Main Campus → North Sub-main → Rack SM01 → HDF-01.
6. AGG-03 route: 3C/5 rear is cable A02; front is A03. Inspect the peer HDF and its exact position.
7. Return to the same conceptual result/context.
8. Select Network B; shared HDFs remain, and 3C/2 becomes its selected position while 3C/5 stays a separate A circuit in the physical grid.
9. Create a saved proposal, preview a route, reload, and verify it remains absent from Installed until it is recorded (see 6a).

See [acceptance-tests.md](acceptance-tests.md) for cases and the [acceptance example](acceptance-example.md) for exact endpoint pairs.

## 6a. Editing and recording installed changes (M5a)

Recording changes installed data: use a seeded development database, never one you want to keep. Then, in the browser:

1. **Make a draft.** Header **Plan: …** → Changes → **New draft** → name it. The drawer now shows the draft picker and "No changes yet".
2. **Delete PANEL-A and read the preview.** In Physical open Building A → Rack A03 → PANEL-A (or select it on the map and use the inspector). Choose **Delete…**: the confirm must read "Removes PANEL-A, its 48 positions and their front/rear bridges and 6 cables (…)" and "Cuts 3 circuits": EDGE-17 port 1 → AGG-03 port 1, port 2 → AGG-08 port 1, port 3 → BB-01 port 1. **Delete in plan**; Installed still has PANEL-A.
3. **Add something.** In the library (**Add**), **Add Access switch…**: a name, Network A, Rack A03, a free unit. Trace in the plan; Installed is unchanged.
4. **Undo.** In the Changes drawer each line links to its object and has **Undo**; undo the delete and PANEL-A is back with its six cables; undo the new switch and anything that depended on it goes too (the toast says so).
5. **Record.** **Record as installed…**: the review step runs the check first; Record stays off until there is a note and Recorded by. Record; the workspace switches to Installed with the same location, the change is there, and the drawer lists the plan as recorded (read-only, with who, when and why).
6. **Make another draft stale.** Make two drafts from the same Installed, record one, then open the other in Plan view: a card says "Installed changed after this draft was made.". **Open Changes** lists at once each change that no longer fits, with its reason; **Drop that change**, then **Update draft**.

Recorded plans stay in the database as the record of the change; reset the development database and reseed to get back to the acceptance fixture.

## 6b. Data-entry rehearsal

Not run: the owner's real data entry replaced it (2026-10-13). The prepared procedure is in [history/data-entry-rehearsal-2026-10-11.md](history/data-entry-rehearsal-2026-10-11.md).

## 7. Performance evidence

Measure separately: database/snapshot fetch, graph construction, traversal from one versus many source ports, result serialization, map projection, rendering, drag/pan/zoom, and route/detail refresh.

Use realistic generated HDF-heavy datasets, including inactive ports, many active networks, dense core racks, and large passive corridors. Record equipment/endpoint/cable counts, hardware/runtime, and measured budgets. No 60 FPS or sub-millisecond claim is approved merely because a small demo looks smooth. Rendering everything at once is not the product's scaling strategy.

## 8. Reporting

What a Sonnet report contains, how Opus reviews it, and what a commit may include are in [way-of-work.md](way-of-work.md). Never stage `.env`, credentials, dependencies, test output or screenshots.

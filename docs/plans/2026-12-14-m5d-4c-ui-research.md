# M5d 4c step 1, the UI research — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a complete set of screenshots of today's app (every screen and state, both themes, two sizes, two data sets) and Fable's research report proposing, screen by screen, how it should look.

**Architecture:** screenshot-only Playwright specs (skipped without `SHOTS`), one per area, sharing a small helper that sets the theme and size, saves `e2e-shots/4c/…png` and appends one index line per picture. The coordinator runs them on the test machine, looks at every picture, and hands the folder to a Fable research subagent that writes the report.

**Tech Stack:** Playwright (`e2e/fixtures.ts`), the existing e2e helpers (`helpers.ts`, `plan-api.ts`, `models-api.ts`), Markdown.

**Spec:** `docs/superpowers/specs/2026-12-14-m5d-4c-ui-research-design.md`

## Global Constraints

- No product code changes: only new files under `frontend/e2e/` and the report under `docs/research/reports/`.
- Every new spec starts with `test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')` and imports `test`/`expect` from `./fixtures`.
- E2E only through `SHOTS=1 npm run test:e2e:remote -- <spec>`, run by the coordinator, never two at once; implementers never run e2e.
- The acceptance fixture is not changed. Hebrew-shaped data is fictional, built in the spec through the API (a plan with commands, recorded) in the lane's own schema.
- Sizes: 1536×864 and 1280×720. Themes: light and dark (`localStorage` key `nettop-theme`, set by `addInitScript` as in `look.screens.spec.ts`).
- Picture path: `e2e-shots/4c/<area>-<state>-<data>-<theme>-<width>.png`, `<data>` is `acc` (acceptance) or `he` (Hebrew-shaped).
- A state that cannot be produced reliably is skipped with an index line `MISSING <area>-<state>: <why>`, never a failing test.
- Before handoff: `npm run typecheck` and `npm run format:check` from `frontend/`.

## Review Focus

1. A state reached through a slow load is photographed before it settles (a spinner, half a tree): each shot waits for the screen's own ready signal (`fitted(page)` on the tree, the page heading or a known row elsewhere) before saving.
2. Two specs writing one index file from parallel lanes lose lines: each spec writes its own `e2e-shots/4c/index-<area>.md`; the coordinator joins them.
3. The dark theme is set after first paint and the shot shows a flash of light: the theme goes in `addInitScript` before `goto`, and each shot checks `document.documentElement` carries the theme the test asked for.
4. A dialog or menu photographed while its open animation runs: wait for it to be visible and stable (`toBeVisible()` then a 300 ms settle, as the 4b shots do).
5. Hebrew-shaped data built in one test is missing in another lane: each spec that needs it builds it in its own `beforeAll` (no cross-spec dependency).

---

### Task 1: the shared shot helper and the acceptance-data specs

**Files:**
- Create: `frontend/e2e/shots.ts`
- Create: `frontend/e2e/4c-frame.screens.spec.ts`, `4c-conceptual.screens.spec.ts`, `4c-physical.screens.spec.ts`, `4c-inventory.screens.spec.ts`, `4c-plans.screens.spec.ts`, `4c-pages.screens.spec.ts` (Trace, Device models, Manage networks, History, empty and error states)

**Interfaces:**
- Produces, in `shots.ts`:
  - `const SIZES: readonly [number, number][]` = `[[1536, 864], [1280, 720]]`; `const THEMES = ['light', 'dark'] as const`.
  - `async function prepare(page: Page, theme: 'light' | 'dark', size: [number, number]): Promise<void>` — `addInitScript` for the theme, `setViewportSize`.
  - `async function shot(page: Page, area: string, state: string, data: 'acc' | 'he', theme: string, width: number, note: string): Promise<void>` — checks the document carries the theme, waits 300 ms, saves the png, appends `| file | area | state | data | theme | width | note |` to `e2e-shots/4c/index-<area>.md`.
  - `function missing(area: string, state: string, why: string): void` — appends `MISSING …` to the same index.
- Each spec loops `THEMES × SIZES` as test cases (one test per theme × size, many shots per test, `test.setTimeout(300_000)`).

- [ ] **Step 1: write `shots.ts`** with the signatures above.
- [ ] **Step 2: write the six specs**, covering at least the states listed in the spec's Step A on the acceptance data: frame (dock open and closed, status line, Settings, Find empty and with results, `?` sheet); conceptual (tree default, a problem kind picked with ‹ ›, a node selected with its drawer, Key open, List, another network); physical (sites, a site, a node, a short and a tall rack, the equipment pages of a switch, an HDF in Pairs and in Pigtails, a panel, a router, a server and a half-unit pair, patching one at a time and range with a port selected and the far-end picker, the add box, Move, Duplicate); inventory (each list, a pill and its value picker, two rows ticked with the batch bar and a reason, Save view, Group by); plans (Installed vs a plan, Changes folded and with a find, a removal that cuts a way up, a stale draft from `staleDraft`, Review, the recorded card, Delete draft confirm); pages (Trace, Device models, Manage networks, History, an empty-results state, a failed request through `page.route('**/api/snapshot*', r => r.abort())` or the nearest request the screen makes).
- [ ] **Step 3: checks.** `npm run typecheck`, `npm run format:check`: clean.

### Task 2: the Hebrew-shaped data and its specs

**Files:**
- Create: `frontend/e2e/he-data.ts`
- Create: `frontend/e2e/4c-he.screens.spec.ts`

**Interfaces:**
- Consumes: `prepare`, `shot`, `missing`, `SIZES`, `THEMES` from `shots.ts` (Task 1); `newPlan`, `command`, `record`, `addRoom`, `addSwitch`, `freeUnit` from `plan-api.ts`.
- Produces, in `he-data.ts`: `async function buildHebrewSite(request: APIRequestContext): Promise<{ site: string; node: string; rack: string; switch48: string; hdf96: string }>` — in a new plan: a site, a node and three racks with long Hebrew names (40+ characters, as `look.screens.spec.ts`'s `HE` and `SW`), a 48-port switch, a 96-position HDF, a panel, cables between them so patching and the tree have content; then `record`. Returns the IDs.
- `4c-he.screens.spec.ts`: `beforeAll` calls `buildHebrewSite`; per theme × size, shots with `data: 'he'` of: the tree with the new switch's node, Physical's node, rack and the switch's and the HDF's equipment pages, patching between the switch and the HDF with a port selected, Inventory Equipment and Ports filtered to the site, Changes of a draft that removes the panel.

- [ ] **Step 1: write `he-data.ts`** with the signature above (reuse `addRoom`/`addSwitch` where they fit; read `plan-api.ts` for the command shapes).
- [ ] **Step 2: write `4c-he.screens.spec.ts`.**
- [ ] **Step 3: checks.** `npm run typecheck`, `npm run format:check`: clean.

### Task 3: run, look, index (coordinator)

- [ ] **Step 1:** `SHOTS=1 npm run test:e2e:remote -- e2e/4c-frame.screens.spec.ts e2e/4c-conceptual.screens.spec.ts e2e/4c-physical.screens.spec.ts e2e/4c-inventory.screens.spec.ts e2e/4c-plans.screens.spec.ts e2e/4c-pages.screens.spec.ts e2e/4c-he.screens.spec.ts`; expected: every test passes; `frontend/e2e-shots/4c/` holds the pictures and the `index-*.md` files.
- [ ] **Step 2:** join the indexes into `e2e-shots/4c/INDEX.md`; look at every picture; add a note to each that shows a problem (as the owner's patching photo: wasted space, low contrast, controls far from the work, long names); list missing states.
- [ ] **Step 3:** fix a spec that photographed the wrong thing and rerun it; commit the specs (`frontend/e2e/shots.ts`, `he-data.ts`, `4c-*.screens.spec.ts`), never the pictures.

### Task 4: the research report (Fable)

**Files:**
- Create: `docs/research/reports/UI second look.md`
- Create: `docs/research/reports/ui-second-look/` (the pictures the report shows, copied from `e2e-shots/4c/`)

- [ ] **Step 1:** read `e2e-shots/4c/INDEX.md` and every picture; the approved demo `docs/history/demos/look-directions-demo.html`; `docs/ui-spec.md`; `frontend/src/shared/theme.css`; decisions D33, D40, D41, D55, D57, D61, D64, D65 in `docs/decisions.md`; the owner's patching photo note in the spec.
- [ ] **Step 2:** research comparable tools on the web (NetBox, Sunbird dcTrack, Device42, patch-panel and cable-management tools, two or three well-made work tools); take principles, not copies; cite each source.
- [ ] **Step 3:** write the report with the six sections of the spec's Step B (the whole app in one page, worst first; principles with sources; screen by screen with the picture, what is wrong, the proposed change as tokens, sizes and layout, and its cost; the light palette as token values with contrast numbers; locked decisions a proposal would reopen, with options; what goes into the 4c demo).
- [ ] **Step 4:** the coordinator reads it, checks every claim against its picture, commits it, and brings the owner the summary and the decisions to make.

# C2, arranging racks — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a node's racks shown in rows of places as they stand in the room, arranged in an explicit arrange mode and saved once on Done for everyone.

**Architecture:** one presentation table (a place per rack: row, column), read and replaced whole through `/api/nodes/{nodeId}/rack-layout`, like the site screen's node positions (`persistence/layout.go`, `GET/PUT /api/sites/{siteId}/layout…`). A pure grid model in the frontend places racks (saved places, then the rest by name), moves and swaps; `NodeLevel` draws it and runs arrange mode; the rack level's strip shows the rack's own row.

**Tech Stack:** Go (pgx, PostgreSQL), React/TS, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-c2-arranging-racks-design.md` (with its 2026-12-14 amendment) and the approved demo `docs/history/demos/arranging-racks-demo.html` (behaviour, words, motion).

## Global Constraints

- At most **5 places per row**; columns 1–5, rows from 1; gaps kept.
- Places are presentation data: never topology, never in a plan, never change a revision; last write wins.
- Racks with no saved place fill the first free places **in name order** (row by row, left to right).
- A rack that exists only in a draft is dashed, has no grip, cannot be dragged or keyed, and takes the first free place after the installed ones.
- Nothing saves while arranging; **Done** saves the whole arrangement in one `PUT`; **Cancel** and Esc restore.
- Words from the demo, verbatim: "Arrange racks", "Arranging racks · drag a rack, or use the arrow keys", "{n} racks moved" ("1 rack moved"), "Cancel", "Done", "New row", "Saved · racks arranged", "Discard the new arrangement?", "Keep arranging", "Discard"; the announcements and the draft rack's tooltip as the demo's notes panel gives them.
- Motion 180 ms ease-out; none with `prefers-reduced-motion: reduce`.
- Feature CSS uses only `theme.css` tokens; names as `TextPiece[]`/`Name`; new UI in `src/features/physical/`.
- Migration `016_node_rack_places.sql` (M7's `015_accounts.sql` arrives later; the runner applies unapplied files by name, so the order is safe). Append-only.
- Go DB tests only via `scripts/go-test-remote.sh`; implementers never run e2e.

## Review Focus

1. A saved place for a rack that has since been deleted or moved to another node: the read ignores it (or the delete cascades); the grid never shows a ghost.
2. Two people arrange the same node: the second Done replaces the whole arrangement (last write wins); no error, no merge.
3. A saved arrangement plus a newly installed rack: the new rack takes the first free place by name and the saved ones stay.
4. A long Hebrew rack name in arrange mode: the name bar stays one line (cut, whole in the tooltip), the grip stays visible.
5. Leaving arrange mode by switching plan, view or node with unsaved moves: same "Discard the new arrangement?" as Back.

---

### Task 1: the table, the store and the API

**Files:**
- Create: `backend/migrations/016_node_rack_places.sql`
- Modify: `backend/internal/persistence/layout.go`, `layout_test.go`; `backend/internal/topology` (a `RackPlace` type next to `SiteLayout`); `backend/internal/httpapi/server.go`, `layout_api_test.go`; `api/openapi.yaml`; `frontend/src/shared/types.ts`, `api.ts`, `api.test.ts`

**Interfaces:**
- Table `node_rack_places(node_id, rack_id PRIMARY KEY, row int ≥1, col int 1–5, UNIQUE(node_id,row,col))`, `rack_id` references the rack with `ON DELETE CASCADE`.
- `topology.RackPlace{RackID string; Row, Col int}`; `(*Store).NodeRackLayout(ctx, nodeID) ([]topology.RackPlace, error)` (404 for an unknown node; places of racks no longer in the node are not returned); `(*Store).SaveNodeRackLayout(ctx, nodeID string, places []topology.RackPlace) error` (replaces the node's places in one transaction).
- `GET /api/nodes/{nodeId}/rack-layout` → `{nodeId, places:[{rackId,row,col}]}` ordered by row, col; `PUT` same body → 204. 422: a col outside 1–5, a row < 1, two racks in one place, a rack twice, a rack not installed in this node. 404 unknown node.
- Frontend: `RackPlace`, `NodeRackLayout` in `types.ts`; `useNodeRackLayout(nodeId)` and `saveNodeRackLayout(nodeId, places)` in `api.ts` (invalidates the read).

- [ ] **Step 1:** persistence tests (remote): read empty; save then read; replace whole; each 422 case; a deleted rack's place gone; a rack moved to another node not returned; revision unchanged.
- [ ] **Step 2:** migration, types, store methods; `scripts/go-test-remote.sh ./internal/persistence -run RackLayout -count=1` passes.
- [ ] **Step 3:** HTTP tests (200/204/404/422) and handlers; openapi paths and schemas (lint: `npx --yes @redocly/cli lint ../api/openapi.yaml --extends minimal` from `frontend/`).
- [ ] **Step 4:** `api.ts` hooks with a unit test of the request; `scripts/go-test-remote.sh` (all), `npm test`, `npm run typecheck` clean.

### Task 2: the grid model

**Files:**
- Create: `frontend/src/features/physical/rackGrid.ts`, `rackGrid.test.ts`

**Interfaces:**
- `type GridRack = { rackId: string; name: string; draftOnly: boolean }`
- `type Grid = { places: Map<string, { row: number; col: number }>; rows: number }`
- `placeRacks(racks: GridRack[], saved: RackPlace[]): Grid` — saved places for installed racks of this node first, then the rest by name (locale compare, as the node's cards sort today) into the first free places, draft-only last.
- `moveRack(grid: Grid, rackId: string, to: {row:number; col:number}): Grid` — empty place: move; occupied by an installed rack: swap; occupied by a draft-only rack or outside cols 1–5 or more than one row below the last used row: unchanged.
- `keyMove(grid, rackId, dir: 'up'|'down'|'left'|'right'): Grid` — one place, same rules; left at col 1 / right at col 5 unchanged.
- `movedCount(before: Grid, after: Grid): number`; `toPlaces(grid, racks): RackPlace[]` (installed only); `gridRows(grid): (string|null)[][]` (rows of 5 for drawing); `rowOf(grid, rackId): string[]` (the rack's row, in column order, for the strip).

- [ ] **Step 1:** tests: name-order fill with gaps from saved places (the demo's start: A03 and A04 at row 1 places 3 and 5); move to empty; swap; refusal onto a draft rack; down at most one row below the others; key moves at edges; `movedCount` 0 after move-and-back; `rowOf`; Review Focus 1 and 3 (a saved place for an unknown rack ignored; a new rack fills the first free place).
- [ ] **Step 2:** implement; `npx vitest run src/features/physical/rackGrid.test.ts` passes.

### Task 3: the node screen's arrange mode and the rack strip

**Files:**
- Modify: `frontend/src/features/physical/NodeLevel.tsx`, `RackLevel.tsx` (the strip), `roomStripModel.ts` if the strip's order lives there; their CSS
- Create: `frontend/src/features/physical/ArrangeRacks.tsx` (the arrange bar and the drag/key handling), `arrangeMotion.ts` (FLIP helper, reduced-motion aware) with a unit test
- Create: `frontend/e2e/arranging-racks.spec.ts`; update specs that assert the node level's card order (grep `frontend/e2e` for the node level's rack cards)

**Interfaces:**
- Consumes Task 1's `useNodeRackLayout`/`saveNodeRackLayout` and Task 2's model.

- [ ] **Step 1:** NodeLevel draws `gridRows(placeRacks(...))`: rack previews in rows of 5, gaps as blank space (no boxes outside arrange mode); the search and other heading actions unchanged; a click opens a rack as today.
- [ ] **Step 2:** the quiet "Arrange racks" ghost button in the heading (as the demo); arrange mode as the spec's amendment: bar, grips, dotted empty places, New row, the rest inert, Esc = Cancel; pointer drag by the name bar with a footprint and live preview; arrow keys on a focused name bar with a polite announcement; Done → one `PUT`, then "Saved · racks arranged" in the status line; Cancel restores; Back, view, plan or node change with moves → the discard dialog (Review Focus 5); draft-only racks dashed, no grip, tooltip.
- [ ] **Step 3:** the rack level's strip shows `rowOf(...)` (the rack's own row, column order) instead of all racks by name.
- [ ] **Step 4:** e2e `arranging-racks.spec.ts`: the button enters the mode; drag to an empty place and Done persists after reload; swap; keyboard move; Cancel restores; Esc; a draft-only rack not draggable; the discard dialog on Back; the strip shows the row. (Coordinator runs it.)
- [ ] **Step 5:** `npm test`, `npm run typecheck`, `npm run build`, `npm run format:check` clean.

### Task 4: docs

- [ ] `docs/ui-spec.md` §4 "A node:" and the rack strip sentence; `docs/status.md`; `docs/code-map/frontend-physical.md` and `backend.md` lines for the new files; the decision line in `docs/decisions.md` (C2 arranging: places, arrange mode, Done saves); `docs/roadmap.md` marks M5d part 5's arranging done (the drop footprint and Copy rack layout popover bullets as they stand).

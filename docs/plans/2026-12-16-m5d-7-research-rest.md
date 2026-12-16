# M5d part 7, the rest of the research: implementation plan

Approved by the owner, 2026-12-16 (scope a–j in [roadmap.md](../roadmap.md), M5d part 7). Source: [the research](../research/reports/Frontend%20improvements%20by%20part.md), Priority 2 and 3. `App.tsx`'s split and the lazy views are already built and are not part of this plan.

## Global constraints

- Branch `m5d-7` from `main`; each task in its own worktree and branch from it, merged back after review. At most two implementers at once in the whole session.
- New words are English, in the folder's own words module as today; the Hebrew sweep of that folder (M5d part 8, sweeps 4a–4f) runs after this plan's task for the folder is merged, so each word is translated once.
- Names stay pieces (`TextPiece[]`); feature CSS uses only `theme.css` tokens; pure modules with tests, thin components.
- Each task updates the e2e specs that assert what it changes (grep `frontend/e2e`), and the docs it touches (`ui-spec.md`, `status.md`, the code map; `decisions.md` for e and f).
- Checks per task: `npm test`, `npm run typecheck`, `npm run build`, `npm run format:check`; Go tasks also `go vet ./...` and `scripts/go-test-remote.sh`; the coordinator runs the touched e2e specs, and the whole remote e2e before the branch is merged.
- If a design below cannot work as written, the implementer stops and reports; nothing else is invented.

## Order

T1 → T2 → T3 → T4 in any order after T1 (two at a time); T5 after Hebrew Task 6 (the server's error codes) is merged into `main`, or with it; T6 and T7 any time. Part 5 (the drop footprint) does not touch these files except T1's hint, which never sits in the rack drawing.

### T1: one "Installed is read-only" hint (a) and Undo as the one verb (e)

- **a.** Every place that today says, in its own words, that Installed cannot be changed (the research counts six; grep the planning, physical, patching, inventory and details folders for "read-only", "Installed", "Open a draft") shows one hint: "Installed is read-only. Changes are made in a draft." with **Open draft** (when a draft exists: opens the newest draft the user may edit) and **New draft** (when the role may make one). For a guest or a Viewer the buttons are not shown and the sentence ends "Sign in as a Planner to make changes." / "Viewers cannot make changes." as `why.ts` already words it. One pure module builds it (`features/planning/readOnlyHint.ts`) and one component draws it.
- **e.** The verb for taking one change out of a draft is **Undo** everywhere ("Drop from plan", "Drop" in Changes, the container foot and stale cards). Amends D19's wording only: add "**Amended by the owner, 2026-12-16:** the action that takes a change out of a draft reads Undo." to D19.
- Tests: Vitest for `readOnlyHint` (each role, draft or none); the e2e specs that click "Drop" are updated.

### T2: patching, cable labels that count up (b) and a find box in the far-end picker (c)

- **b.** After a cable is given a label that ends in a number (C-101, A3-07), the next cable patched in the same session is offered the next one (C-102, A3-08), keeping zero padding; a label already used in Installed or the draft is skipped. Offered, never forced: the field is filled and selected. Pure `nextLabel(prev, used)` with tests (no number, padding, skip used, 99→100).
- **c.** The far-end picker gets a find box on top ("Find equipment…"), filtering by name pieces, rack and node, case and spacing ignored; arrow keys and Enter work; the list stays grouped as today. Amends nothing (D28's "never one long list" is kept).

### T3: a label-printer CSV (d)

- One label per end already exists (M5d part 1, INV-19: `buildLabels`, two labels per cable, each with this end first). What remains is the **label-printer CSV** beside the PDF ("Labels CSV"): the same selection, one row per end in `buildLabels`' order, columns `label, end, equipment, port, far_equipment, far_port`; the existing formula-injection guard (`csvCell`) on every cell. (Corrected by the coordinator, 2026-12-16: the plan first asked for a "One per cable | One per end" toggle, which the app had already made obsolete.)

### T4: Set model may overwrite typed values (f)

- Set model (one or many) gets a tick, off by default: "Also replace values typed by hand". Off is today's D51 rule (fills only empty fields). On, the Changes line says how many typed values it replaced. Amends D51: add "**Amended by the owner, 2026-12-16:** Set model may, by an opt-in tick, replace typed values too." Backend only if the plan command needs a flag (read `setModelMany.ts` and the command first; if it is client-side, no backend change).

### T5: server errors beside their field (g)

- With the error codes and fields of Hebrew Task 6 (`APIError.code`, `APIError.fields`), a refusal that names a field (a name already used, a unit taken, a rack full) is shown under that field in the add box, Edit details and the network and model forms, and the form keeps what was typed; other refusals stay where they are today. A pure `fieldOf(code)` map with tests.

### T6: ESLint (h) and a deterministic TP-08 (i)

- ESLint (flat config) with `typescript-eslint` recommended and `eslint-plugin-react-hooks` (rules-of-hooks error, exhaustive-deps warn); `npm run lint`; fix every error; warnings listed in the report for the coordinator. CLAUDE.md's command list gains `npm run lint`.
- TP-08 (Back returns to the tree with its viewport): find why it fails now and then in the full run (status.md, Known limits) and make it wait on the state it asserts, not on time; remove the known-limit line when it has passed five full runs.

### T7: narrower refetches after a direct fix (j)

- A direct fix (Edit details, a port fix, Set model) today refetches the whole topology (7.7 MB on campus). It updates the cached snapshot in place from the fix's answer and refetches only the history and the change log; query keys are centralised in `shared/queryKeys.ts`. If the fix's answer lacks what the snapshot needs, the task reports it before changing the API.
- Tests: Vitest for the cache update; the e2e for direct fixes unchanged and green; the scale timing of a fix noted in status.md.

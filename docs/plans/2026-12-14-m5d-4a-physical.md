# M5d part 4a, the Physical screens: implementation plan

> **For agentic workers:** the project's way of work applies ([way-of-work.md](../way-of-work.md)): one Opus implementer per task, test-first, in its own worktree, **never commit**; a Fable reviewer reads each task cold; the coordinator reruns the checks, runs the remote e2e and commits. Independent tasks run in parallel worktrees (see "Order and parallel work"). Steps use checkbox (`- [ ]`) syntax.

**Status of this plan:** **approved** (the owner, 2026-12-14: all eight calls as recommended; D61).

**Goal:** the Physical screens as [the approved look demo](../history/demos/look-directions-demo.html) (direction C, "Rack") shows them, with the owner's note of 2026-12-08: how full a rack is in its heading; the node's racks in a row with names and a network stripe; **a bigger rack drawing** with taller units, so a shared unit shows each half's name and type on two lines; free units that show their two halves only while a device that can be half width is dragged or added, on hover, or when one half is taken; one unit format; quieter faceplates and a large face; the path card naming each cable by its label; and the research's Physical items that are not done yet ([Frontend improvements by part](../research/reports/Frontend%20improvements%20by%20part.md), "The Physical explorer").

**Architecture:** frontend only. No API, no migration, no change to `types.ts`. Pure, unit-tested modules carry the numbers and words (`rackFill`, the cabinet sizes, the half zones, the room strip's model); components stay thin. The rack drawing stays our own grid (not React Flow). Every name stays `TextPiece`/`Name`/`Pieces`; every unit text comes from `unitText`; feature CSS uses only `var(--…)`, a raw size only as a named token in `theme.css` (listed in `theme.test.ts`'s `SIZE_TOKENS`) or inside a `/* hardware geometry */` block with its reason.

**Tech stack:** React + TypeScript, Vitest, Playwright lanes (remote only).

**Spec:** [roadmap.md, M5d](../roadmap.md#m5d--the-instrument-look-and-the-frontend-fixes) part 4 (its Physical sentences and the owner's note of 2026-12-08) and C2's faceplate and mini-rack bullets; [ui-spec.md §4](../ui-spec.md); D33, D43–D45, D50, D52, D55, D57, D59; the demos [look-directions](../history/demos/look-directions-demo.html) (C, Rack), [physical-space](../history/demos/physical-space-demo.html) and [active-devices](../history/demos/active-devices-demo.html) (halves).

## Global constraints

- **Words, from the demo and the owner's answers:** the rack heading's facts "24U · 9U used · 15U free · largest gap 8U (U3–10)" (halves count 0.5: "11.5U free"; a full rack "largest gap none"); units low to high with one U: "U7", "U10–12", "U7 left" (Q6); a free run "U9–11 · 3U free" (Q6); the node card "9U used · 15U free · largest 8U"; "No racks in this node yet." (Phys-18); Connects to "N devices · M cables" (Phys-21); the details line "· 3 free on the front" (Phys-22); ‹ › named "Previous in this rack: EDGE-16" (Phys-13).
- **In a plan** every count is of what the plan draws (installed plus proposed), like the drawn rack; in Installed, of installed equipment only.
- **Names are never joined:** a block's accessible name is built from pieces ("EDGE-17, Switch, U10–12, Network B" with each name a `{name}` piece, then `piecesText` only for the `aria-label`).
- **Colour follows state:** another network's device is drawn with a grey stripe and plate and its label at full contrast, never with `opacity` (Phys-9).
- **Nothing here changes data:** the room strip's order, the hover halves and the drag zones are drawing aids; a drop or a click calls today's `onMoveEquipment` / `onCreateEquipment` / `addSession.openAt` and nothing else.
- **Locked decisions are not reopened:** D50 (the face fits its card; the path card under the face; a click shows a unit beside the rack) and D52 (the path card's cable lines open the cable card) stay; this part only **amends** D50's rack sizes and D52's "no cable names" line, and only as the owner answers Q1 and Q4.
- E2E only through `npm run test:e2e:remote`, run by the coordinator, never two at once; an implementer never runs e2e. Specs import from `e2e/fixtures.ts`; the acceptance fixture is not changed; halves use 2b's `addActiveDevices(request, planId)` in a draft of the spec's own. New browser cases are **PS-01…** (Physical screens), each task in its own spec file so parallel tasks never edit one file. Before every handoff: `npm test`, `npm run typecheck`, `npm run build`, `npm run format:check` (from `frontend/`); Go is not touched (say so in the report).
- **Review of every task:** a Fable reviewer reads it cold against this plan and roadmap M5d part 4; the coordinator reruns every check, the whole remote e2e, and looks at `SHOTS=1` screenshots in both themes (1536×864 and 1280×720) for every task that changes a drawing. One review of the whole branch before merging.

## The owner's calls (all eight approved as recommended, 2026-12-14; D61)

1. **The bigger rack drawing: how tall and how wide.** Today the rack level's rack fits the window: units 12–26px, 190–250px wide beside a chosen unit, up to 400px alone (D50). *Recommendation:* units **32px** (growing to 40px when the window has room), never smaller, so every block has two lines; a rack taller than the window scrolls inside its own box with the chosen unit kept in view, and the path card stays on screen; **300px** wide beside a chosen unit (so a half is wide enough for "SRV-01" over "Server"), up to 400px alone as today. In Installed, runs of 3+ free units stay folded into one row, which keeps most racks short. Amends D50's rack sizes only.
2. **What a block's two lines say.** *Recommendation:* line 1 the name; line 2 its type, plus the size for full width: "Switch · 24 ports", "Patch panel · 24", "HDF · 12 rows", "Lancast · 2 converters", a rack item's type ("UPS"). A half shows the name over the type only ("SRV-01" / "Server", "WLC-01" / "Wireless controller"), cut with "…" at its end and whole in the tooltip. The network is the stripe, the unit is the number column, Proposed is the dashed outline (as today); the role is not repeated (it is in the type for routers and servers, and in the details).
3. **Free halves: where and how they appear.** *Recommendation:* **only in a plan** (in Installed a free unit is just free; a unit with one half taken shows its free half in both, as today). A free unit shows its two halves (a thin line down the middle) while the pointer is over it, while a 1U device that is not an HDF is dragged over it, and while the add box is open on it with a half-width-capable item. The pointer decides: over the **left or right third** that half lights ("U7 left"); over the **middle third** both light together (the whole unit, the default, as D59 says a device is full width unless asked). A click or a drop lands on what is lit: a click opens the add box there (on a half: Half width on and fixed, as Part 1's free half does), a drop moves the device there or opens the add box there for a library item. Something that cannot be half width (2U or more, an HDF) never shows halves. From the keyboard, Enter or Space on a free unit opens the add box for the whole unit, where Half width is one button.
4. **The path card names each cable by its label** (the roadmap's "the path with cable labels"; D52 said the path card has no cable names). *Recommendation:* each cable line on the **path card** shows its label above the line (the cable ID in grey when it has no label), cut with "…" when the line is short, whole in the tooltip; a click still opens the cable card. The Trace page's drawing stays as it is until part 6 (B, the trace), which decides it with the walk table. Amends D52's "no cable names" for the path card only.
5. **The node's racks in a row on the rack level** (the demo's strip above the rack). *Recommendation:* yes: every rack of the node as a small mini rack (its name, a 2px network stripe per block, free space faint), in name order, in one row that scrolls sideways with the current rack marked and kept in view; a click opens that rack (this is also the research's "step to the next rack", Phys-14). Part 5 (C2, arranging racks) later shows the rack's own row of the room in its real order (rows of at most 5) in the same place. The node level keeps its rack cards.
6. **One unit format everywhere.** Today "U7–U9" (most places), "11–9 · 3U free" (free runs, high to low) and bare numbers (the rack's number column). *Recommendation:* every text that names units reads low to high with one U: **"U7", "U7–9", "U7 left"** (the Changes list, the Work list, sheets, tooltips, the add box, the heading), the free runs **"U9–11 · 3U free"**, and the Inventory's largest gap "8U, U3–10". The rack's number column stays bare numbers (it is a ruler, D50).
7. **The face's smallest jacks.** The research asks for 24px jacks (an accessibility minimum) or a Compact | Large switch; D50 keeps 18px so a 32-row HDF fits in bands. *Recommendation:* keep 18px and no switch; fix the one real fault: in **Pigtails** a jack under 26px shows its two fibers on one line ("9/10") instead of two lines that overflow it (Phys-10). Keyboard and screen-reader users already reach every jack with the arrow keys.
8. **What waits for a later part.** *Recommendation:* leave these out of 4a: the drop that shows a device's whole footprint and whether it fits (Phys-1, with the move cursor Phys-24): **part 5**, as the roadmap already says; the rear view of a rack (Phys-4) and rack unit reservations: **after M5d**, each needs new data and a demo first; moving a block with Alt+↑/↓ (Phys-16), the face as a proper grid for screen readers (Phys-5) and a hover/focus line for a jack's state (Phys-6): **part 7** (the rest of the research).

## What is already done (not rebuilt here)

- **Quieter faceplates** (C2's bullet): free jacks are a socket darker than the plate with a rim, numbers at medium weight, the selected jack a ring outside it, a faulty jack hatched with a red light (M5d.2, D55). Task 5 compares the faces with the demo in both themes and changes only what differs.
- **A large face:** the face is sized to its card, up to 56px (60px for an HDF) (D50).
- **The rack's 4px stripe** and a router's split stripe (2b part 1), the mini racks' stripes, halves side by side.
- Research items done by parts 1–3: Phys-11 (steel hatches, M5d.2), Phys-17 (meta lines as pieces), Phys-23 and Phys-26 (M5d.1), Phys-3's node-level buttons (each rack's name is its Open button, each block its own button; M5d.3).

## Research items: in this part, or later

| Item | Where |
| --- | --- |
| Phys-2 how full a rack is | Task 1 |
| Phys-7 one unit format | Task 1 (`unitText`), Task 2 (runs, rack texts) |
| Phys-3 a block's accessible name and Enter to open | Task 2 |
| Phys-9 no opacity on other networks | Task 2 (rack), Task 4 (mini racks) |
| Phys-20 print sheet without tutorial lines; Phys-25 the plate width a token; Phys-28 "Available" | Task 2 |
| Phys-15 Enter/Space and a click on a free unit open the add box; the empty rack's hint | Task 3 |
| Phys-8 free space on mini racks; Phys-14 the next rack; Phys-18 the empty node; Phys-19 rack search from 4 racks; Phys-27 the network as a chip | Task 4 |
| Phys-10 Pigtails in small jacks; Phys-12 visible captions; Phys-13 ‹ › names; Phys-21; Phys-22; focus on Go to peer | Task 5 |
| Trace-2's label on the path card (Q4) | Task 6 |
| Phys-1, Phys-24 | part 5 (Q8) |
| Phys-4, reservations | after M5d, needs data and a demo (Q8) |
| Phys-5, Phys-6, Phys-16, the 24px floor | part 7 (Q7, Q8) |

## Review focus

1. **A tall rack at 1280×720 with a unit chosen:** the rack scrolls inside its box, the chosen unit is in view, the path card is fully in the window, and the page itself does not scroll sideways. Task 2.
2. **Halves never offered for what cannot take one:** dragging a 2U switch or an HDF over a free unit, or the add box with an HDF, shows no halves; a drop there is a whole-unit drop. In Installed no hover halves. Task 3.
3. **Counts in a plan:** the heading, the node card and the Inventory's Racks list agree for a rack with a proposed half device (11.5U free), and in Installed they ignore it. Task 1.
4. **Hebrew names** in a half's two lines, the room strip, the heading and the cable labels stay isolated and cut at their end. Tasks 2, 4, 6.
5. **Nothing reopened:** the path card is still under the face and opens the cable card; a click on a unit still shows it beside the rack; Esc and the empty-space click still show the rack alone. Tasks 2, 6.

## Order and parallel work

- **2b Part 2 runs in parallel** (the owner, 2026-12-14): its Tasks 2, 3, 4 and 7 now, on their own branches; its Tasks 5 and 6 (moving and duplicating onto halves) **after this part**. So **this part's Task 3 builds the drop on a free half itself**: `canTakeHalf(e)` (`height === 1 && kind !== 'hdf'`) in `features/planning/placement.ts`, and `dropInto(payload, rackId, unit, handlers, half?)` with `DropHandlers.onMoveEquipment(equipmentId, rackId, unit?, half?)` in `physical/drops.ts`, exactly as 2b Part 2's Task 5 names them; Part 2's Task 5 then reuses them and adds only the Move form. 2b Part 2's Task 4 adds Networks… to `PhysicalExplorer.tsx`'s ⋯ menu: whichever merges second resolves that one menu.
- **Task 1 first** (it changes `unitText`, which the others' tests read).
- Then **Tasks 2, 4, 5 and 6 in parallel**, each in its own worktree from Task 1's commit. Shared file: `physical.css`, where each task edits only its own section (Task 2 the rack cabinet and blocks, Task 4 the mini racks and the new strip, Task 5 the face, the details line and the side column); the coordinator merges them in the order 2, 4, 5, 6 and reruns the checks. Task 6 touches no physical file.
- **Task 3 after Task 2** (both are `RackElevation.tsx`).
- **Task 7 last** (docs and review pictures).

---

### Task 1: how full a rack is, and one unit format

**Files:** `frontend/src/shared/equipment.ts`, `shared/unitText.test.ts`; new `frontend/src/features/physical/rackFill.ts` (+ `rackFill.test.ts`); `features/physical/PhysicalExplorer.tsx` (the rack level's meta line only); `features/physical/NodeLevel.tsx` (the card's small line only); `features/physical/explorerModel.ts` (`RackPreview` gains `fill`); `features/inventory/racks.ts` (+ its test: the gap text and the shared count); every test that asserts the old "U7–U9" form (grep `U[0-9]+–U`), and e2e specs that read it; new `frontend/e2e/rack-fill.spec.ts`.

**Interfaces:**
- `unitText(e)` reads "U7", "U7–9", "U7 left"/"U7 right": the short form becomes the only form; the `range` argument is removed and its callers simplified (`planning/summary.ts`).
- `rackFill(units: number, placed: readonly { unit: number; height?: number; half?: 'left' | 'right' }[]): { units: number; used: number; free: number; largest?: { bottom: number; top: number; size: number } }`: a half counts 0.5, two halves of one unit 1; a unit with a half taken is not free for the largest gap (a full device cannot go there); equipment outside the rack is not counted.
- `fillPieces(fill): TextPiece[]` → "24U · 9U used · 15U free · largest gap 8U (U3–10)"; "largest gap none" when full. `gapText(fill)` → "8U, U3–10" for the Inventory.
- The rack level's heading meta is `fillPieces` then the scope note (it replaces "24U · front elevation"); the node card's line is "9U used · 15U free · largest 8U" plus " · 2 proposed" as today; `buildRackRows` uses `rackFill` for used, free and gap.

- [ ] **Step 1: failing tests.** `unitText`: "U7–9" for height 3; halves unchanged. `rackFill`: an empty 24U rack; Rack A03's shape with a 2U device and a 1U at the top; one left half on U5 → free 23.5 and the largest gap skips U5; two halves on U5 → used 1; equipment past the top is ignored; a full rack → `largest` undefined. `fillPieces` and `gapText` text. `buildRackRows` gap "8U, U3–10" and used/free with a half. E2E PS-01 (`rack-fill.spec.ts`): Rack A03's heading reads its used, free and largest gap; in a draft with `addActiveDevices` the heading and the node card both count the halves.
- [ ] **Step 2:** `npm test -- rackFill unitText racks`; expected FAIL.
- [ ] **Step 3:** implement; update every test and spec that asserted "U7–U9".
- [ ] **Step 4:** tests pass.
- [ ] **Step 5:** checks (global list).

### Task 2: the bigger rack drawing

**Files:** `features/physical/cabinet.ts` (+ `cabinet.test.ts`), `RackElevation.tsx`, `PrintSheet.tsx`, `exportSheet.ts` (+ `sheets.test.ts`), new `features/physical/blockLines.ts` (+ test), `physical.css` (rack cabinet, units, blocks, halves; nothing else), `shared/theme.css` and `theme.test.ts` (`--rack-w`, `--rack-unit-min`, `--rack-unit-max`, `--rack-plate-dot`), `features/frame/ShortcutsSheet.tsx` (one line: Enter on a chosen unit opens its page); e2e `faceplates.spec.ts`, `rack-level.spec.ts`, `rack.spec.ts`, `visual-pass.spec.ts`, `frame.spec.ts` (their unit-size and run-text asserts), new `frontend/e2e/rack-drawing.spec.ts`.

**Interfaces:**
- `compactUnitPx(room, rows)`: from **32 to 40px** (Q1; the constants `COMPACT_MIN_UNIT_PX`, `COMPACT_MAX_UNIT_PX`), never below; the cabinet scrolls inside its box beyond that (today's scroll and keep-in-view code, unchanged).
- `--rack-w: 300px` beside a chosen unit (Q1); `--rack-w-only` unchanged.
- `blockLines(e, facts): { name: string; second: TextPiece[] }` (Q2): the second line "Switch · 24 ports", "Patch panel · 24", "HDF · 12 rows", "Lancast · 2 converters", a rack item's type; a half's second line is `typeLabel` only. Both lines from 30px of block height (every block at Q1's sizes); the old one-line `blockDetail` stays for the printed sheet.
- `blockName(e, facts, networks): TextPiece[]` → the accessible name "EDGE-17, Switch, U10–12, Network B" (a router "…, Network A and Network B"; a proposed block adds ", proposed"); the block's `aria-label` is its `piecesText`.
- Enter on the chosen block opens its page (Enter on another block chooses it, as a click does); Esc and the empty-space click are unchanged.
- A free run reads `unitText({unit: bottom, height})` + " · 3U free" ("U9–11 · 3U free", Q6); the printed sheet's free units read the same instead of "Available" (Phys-28); its side notes ("A 3U HDF is one object…", "Teal = …", the drop hint) go; the sheet's header band already has the date and the plan, and gains the installed revision and the fill line (Phys-20; `PrintSheet.tsx`, `exportSheet.ts`).
- Another network's block: grey stripe (`--steel-5`) and a quieter plate (`--steel-2`), its name at full contrast; no `opacity` (Phys-9).
- The plate's port dots use the `--rack-plate-dot` token instead of `count * 5` px (Phys-25).

- [ ] **Step 1: failing tests.** `compactUnitPx` never below 32, at most 40; `blockLines` for a switch, a panel, an HDF, a Lancast, a rack item, a half server, an Other device (its text), a Hebrew name; `blockName` for a router of two networks and a proposed block. E2E PS-02–PS-05 (`rack-drawing.spec.ts`): at 1536×864 every block of Rack A03 shows two lines and the shared unit shows "SRV-01"/"Server" and "WLC-01"/"Wireless controller" (draft with `addActiveDevices`); at 1280×720 with a unit chosen in Core 01 the path card is fully visible and the rack scrolls inside its box; Enter on the chosen block opens its page; with Network B chosen, a Network A block has no opacity below 1.
- [ ] **Step 2:** fail. **Step 3:** implement; update the five specs' asserts (unit px 32+, "U9–11 · 3U free"). **Step 4:** pass.
- [ ] **Step 5:** checks (global list) and `SHOTS=1` rack screenshots in both themes for the owner.

### Task 3: free halves on hover, drag and add; a click on a free unit

**Depends on:** Task 2. It adds `canTakeHalf` and the half drop (`dropInto(…, half)`) itself (see Order and parallel work).

**Files:** new `features/physical/halfZones.ts` (+ test); `features/physical/RackElevation.tsx` (the free unit row and the drag start of a block); `features/physical/drops.ts` (+ test, if the payload needs the height); `features/planning/addSession.ts` (+ test: what is being dragged), `features/planning/LibraryItems.tsx` (drag start sets it), `features/planning/AddBox.tsx` / `boxModel.ts` (the preview names the half); `physical.css` (the free unit's halves only); new `frontend/e2e/rack-halves.spec.ts`.

**Interfaces:**
- `addSession` gains `dragging?: { canHalf: boolean }`, set at drag start (a library entry from its item; an equipment block from `canTakeHalf`, added by this task) and cleared at drag end or drop.
- `halfZone(x: number, width: number): 'left' | 'whole' | 'right'`: the outer thirds are the halves, the middle third the whole unit (Q3).
- `showHalves({ canEdit, hover, dragging, box }): boolean`: only with `canEdit`; on hover; while `dragging.canHalf`; while the box is open on this unit with a half-capable item. Never for an HDF or a 2U+ item.
- The free unit row (a plan only): with halves shown, a thin line down the middle and the zone under the pointer lit; **a click** opens the add box at that unit (`addSession.openAt(rackId, unit, half?)`, half from the zone; a picked library entry still creates at once as today); **a drop** calls `dropInto(payload, rackId, unit, handlers, half?)`; Enter or Space opens the box for the whole unit (Phys-15). The box's preview lights the chosen half when Half width is on.
- The empty rack in a plan says "Click a free unit, or drag from the library." (the research's empty-rack line, in this part's words).

- [ ] **Step 1: failing tests.** `halfZone` at 0, 0.2, 0.5, 0.8, 1 of the width; `showHalves` for Installed, a plan with hover, dragging a 2U switch, dragging a 1U server, the box open with an HDF. `addSession` sets and clears `dragging`. E2E PS-06–PS-08 (`rack-halves.spec.ts`, a draft with `addActiveDevices`): hovering a free unit's right third and clicking opens the add box with Half width on, Right; a click in its middle opens it full width; Enter on a free unit opens the box; dragging SRV-09 (1U) over a free unit lights a half and the drop puts it there; in Installed hovering shows no halves.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list).

### Task 4: the node's racks in a row, and the mini racks

**Files:** new `features/physical/MiniRack.tsx` (one small rack: name, blocks, stripes, free runs; used by the node level and the strip), new `features/physical/RoomStrip.tsx`, new `features/physical/roomStrip.ts` (+ test); `features/physical/explorerModel.ts` (+ test: `RackPreview.freeRuns`), `NodeLevel.tsx`, `RackLevel.tsx` (the strip above the rack; the chosen unit's network as a `Chip`, Phys-27), `PhysicalExplorer.tsx` (the node's previews passed to the rack level; the search threshold; the empty node), `physical.css` (mini racks and the strip only); new `frontend/e2e/room.spec.ts`; `e2e/physical.spec.ts` if it reads "No racks match.".

**Interfaces:**
- `RackPreview.freeRuns: { bottom: number; top: number }[]`: runs of 3U or more, drawn faint with "9U" when the run is 18px or taller (Phys-8).
- Mini racks (C2's bullet): a block's name only on blocks of 2U or more; a 2px stripe on every block; another network's block greyed, no opacity (Phys-9).
- `roomStrip(previews, currentRackId): { racks: RackPreview[]; current: number }` in name order (Q5); `RoomStrip` is a `nav` named "Racks in {node}", one button per rack ("Open Rack A04"), the current one `aria-current="page"`, kept in view; a click opens that rack (Phys-14). Part 5 replaces the order.
- Node level: "No racks in this node yet." (with Add rack in a plan, as today's `AddContainer`) when the node has none (Phys-18); the rack search from 4 racks or 30 equipment (Phys-19).

- [ ] **Step 1: failing tests.** `freeRuns` for a rack with runs of 2, 3 and 9 units and halves; `roomStrip`'s order with a Hebrew rack name and the current index. E2E PS-09–PS-11 (`room.spec.ts`): Rack A03's level shows Building A's racks in a row with A03 current; a click on the next opens it; a mini rack shows no name on a 1U block and a faint "nU" on a long free run; a node with no racks says "No racks in this node yet.".
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list) and screenshots.

### Task 5: the equipment page and its face

**Files:** `features/physical/FaceView.tsx`, `faceFit.ts` (+ `faceFit.test.ts`), `EndpointDetail.tsx`, `EquipmentBar.tsx`, `ConnectsToCard.tsx` (+ `connectsTo.test.ts` if the head moves to the model), `EquipmentPage.tsx`, `equipmentModel.ts` (+ test), `physical.css` (the face, the details line and the side column only); e2e `equipment-page.spec.ts` (the ‹ › names), `equipment-work.spec.ts` (Connects to's head), new `frontend/e2e/face-polish.spec.ts`.

**Interfaces:**
- Pigtails under 26px: one line "9/10" (`faceFit`'s threshold `PIGTAIL_ONE_LINE_PX = 26`; Q7, Phys-10).
- `EndpointDetail`'s chain boxes show their verb as visible text ("Go to peer", "Switch to rear") and the accessible name starts with it (Phys-12).
- ‹ › buttons: `aria-label` "Previous in this rack: EDGE-16" / "Next in this rack: EDGE-18" (Phys-13).
- Connects to's head "2 devices · 18 cables" (Phys-21); the details line "· 3 free on the front" for a passive's shown side (Phys-22).
- Go to peer moves focus to the far jack once its page is drawn (the research's focus item).
- The faces against the demo in both themes: socket, rim, number weight, the selected ring; only what differs changes (CSS).

- [ ] **Step 1: failing tests.** `faceFit` picks one line below 26px in Pigtails; the head and details texts; E2E PS-12–PS-14 (`face-polish.spec.ts`): a 32-row HDF in Pigtails at 1280×720 has no jack whose text overflows it; Go to peer lands focus on the far jack; ‹ › have the names; update EP-0x asserts for the new labels.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list) and screenshots of a switch, a panel and an HDF face in both themes.

### Task 6: the path card names its cables

**Files:** `features/paths/pathLine.ts` (+ `pathLine.test.ts`), `PathPlates.tsx`, `PathBar.tsx`, the paths CSS; new `frontend/e2e/path-labels.spec.ts`.

**Interfaces:**
- `PathCable` gains `label?: string` (the cable's `details.label`) and `id` stays `linkId`.
- `PathPlates` takes `cableNames?: boolean` (on in `PathBar`, off on the Trace page until part 6, Q4); with it each cable line shows the label above the line, or the ID in the muted mono when there is none, cut with "…" when longer than the line, whole in the title; the line stays the button that opens the cable card (D52).

- [ ] **Step 1: failing tests.** `pathLine` carries the label; E2E PS-15 (`path-labels.spec.ts`): the acceptance fixture's cables have no labels, so the spec first gives one cable of EDGE-17 port 1's path a label by a direct fix through the API (`POST /api/installed/fixes`, its own lane); the path card shows that label and the other cables' IDs in grey, a click on the labelled one opens its cable card, and the Trace page's drawing shows no names.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list).

### Task 7: the docs and the review pictures

**Files:** `docs/status.md` (what now runs under a new "M5d.4a, the Physical screens" section; Now / Next), `docs/ui-spec.md` §4 (the rack's sizes, the two lines, the halves, the strip, the unit format, the path card's labels), `docs/decisions.md` (the new decision with the owner's answers and its date; it amends D50 and D52 as answered), `docs/roadmap.md` (M5d part 4: the Physical sentences marked built, the later items named with their part), `docs/testing.md` and `docs/acceptance-tests.md` (PS-01…), `CLAUDE.md` (the new modules: `rackFill`, `blockLines`, `halfZones`, `roomStrip`, `MiniRack`, `RoomStrip`; `addSession.dragging`; `unitText`'s one form); `frontend/e2e/look.screens.spec.ts` (16-rack-level, 17-equipment-page, both themes).

- [ ] **Step 1:** the docs, one fact in one place (way-of-work, "Keeping the docs true").
- [ ] **Step 2:** `SHOTS=1 npm run test:e2e:remote -- e2e/look.screens.spec.ts` (the coordinator), the pictures shown to the owner beside the demo.
- [ ] **Step 3:** checks (global list), the whole remote e2e, the whole-branch review.

# 2b Part 2, active devices soon after: implementation plan

> **For agentic workers:** the project's way of work applies ([way-of-work.md](../way-of-work.md)): one Sonnet implementer per task, test-first, **never commit**; Opus reviews each task, and commits after the owner says. Steps use checkbox (`- [ ]`) syntax.

**Goal:** what Part 1 left for "soon after": a server's or other device's way up and Show on map through its switch; Find AGG / BB from a server ("Reaches EDGE-17 port 5 (a switch)"); **Networks…** on a router or firewall; Move onto a half (and a drop on a free half); the Inventory's two server Problems; Duplicate keeping the type, the networks and the half; the delete preview naming the devices behind a deleted switch; What it is changed with Edit details.

**Architecture:** everything reads what Part 1 built: `topology.NetworksOf`, `EquipmentNetworks`, `Half` and `move_equipment`'s `half` (backend); `endDevices(index)` (`behind`, `wayUp`), `networksOf`, `typeLabel`, `unitText`, `movePlacement` and the free-half targets of `RackElevation` (frontend). Only two things are new on the backend: the plan change **`set_networks`** (an overlay entry like a placement, allowed by `Diff` and written by Record) and a start outcome **`reached_device`** for a server's search. One small migration (014) lets History list a networks change.

**Tech stack:** Go (planning, persistence, pathfinding, httpapi), PostgreSQL migration 014, React + TypeScript, Vitest, Playwright lanes.

**Spec:** [roadmap.md, 2b](../roadmap.md) ("What the owner sees", "In two parts", "The rules"), [the approved demo](../history/demos/active-devices-demo.html) (steps 4, 6, 7 and 9 are Part 2's screens) and [Part 1's plan](2026-12-08-active-devices.md) (its "Part 2" list and review findings).

## Global constraints

- Copy from the demo, word for word: "Connected to EDGE-17 port 5", then "then EDGE-17's way up: …"; "Not cabled: a Problem in the Inventory"; "Reaches EDGE-17 port 5 (a switch). A server stops at the first active device." with the button **Open EDGE-17's trace**; the Networks… dialog: title "Networks of RTR-01", "Router RTR-01 is on the tree of each network ticked, at the top. It keeps the router's ports and cables, and goes into this plan's Changes.", the field "Networks (at least one, all equal)", the error "Tick at least one network.", the note "To make it another kind of device, delete it and add it again.", the button **Change networks** (disabled while nothing is ticked or the ticks are unchanged); the Changes line "Changed networks: RTR-01, Network A, Network B"; the Move form's "Now: Site A › Building A › Rack A03 · U9. It keeps its cables.", **Half width** with "Only free halves are listed." / "Full width: only free units are listed." / "Only a 1U device that is not an HDF can take a half.", and a half listed as "U7 right half"; the Problems "Not cabled" and "Cabled into EDGE-22, a Network B switch; SRV-04 is in Network A".
- `set_networks` is for a **router or firewall only** (installed or added by the plan). A switch's or a server's network is C3 (roadmap 2b, "Not in 2b"): refused with "Only a router's or firewall's networks can be changed here."
- Roles, types and Find AGG / BB's rules do not change (the owner): `reached_device` only names where a **server's or other device's** port stops; no route or mismatch is added or removed by it.
- Every name stays `TextPiece`/`Name`/`Pieces`; a unit is always `unitText`; feature CSS uses only `var(--…)`.
- Unit tests (Go and Vitest) build their own small snapshots; a name there that the acceptance fixture lacks (EDGE-18, SRV-03) is made up for that test. Only the e2e specs use the fixture plus the helper's devices.
- E2E only through `npm run test:e2e:remote`, never two at once; specs import from `e2e/fixtures.ts`; the acceptance fixture is not changed: new specs go in `e2e/active-devices.spec.ts` (AD-07 onward) on a draft built with `addActiveDevices(request, planId)` from `e2e/helpers.ts`, which Task 3 extends (below). Before every handoff: `go vet ./...`, `scripts/go-test-remote.sh ./... -count=1` (the database tests on the test machine), `npm test`, `npm run typecheck`, `npm run build`, `npm run format:check`, the whole remote e2e; `npx --yes @redocly/cli lint ../api/openapi.yaml --extends minimal` when openapi changes.
- **Review of every task**, as in Part 1 (the owner, 2026-12-08: be extra careful): a separate reviewer reads the task cold against this plan and roadmap 2b; the coordinator reruns every check and the whole remote e2e; the owner sees the findings, fixes and results before the commit. One review of the whole branch before merging, unless the owner says otherwise.

## The owner's calls (all four approved as recommended, 2026-12-13)

1. **Migration 014** adds `'networks'` to `plan_objects.change` (today `added|moved|removed`), so a recorded Networks… change lists the plan in the router's History. It only allows a new value: old code never writes it, so it is two-version safe (no D58-style exception). Approved.
2. **The Move form** (⋯ Move to another rack…) keeps its label and its typed **Unit** for full width; **Half width** replaces the unit with a **To** list of the rack's free halves only. The demo shows a list in both modes; keeping the typed unit changes nothing that works today. Approved.
3. **The delete preview** names only the devices that would have **no** way up left ("Leaves 2 devices with no way up: Server SRV-01, Wireless controller WLC-01."); a server also cabled to another switch is not named. Approved.
4. **Show on map on a server that is not cabled** stays on the current view and writes to the status line "SRV-09 is not cabled, so it is on no network's tree." Approved (not hiding the menu item).

## Review focus

1. **A Networks… change on an installed router, then recorded:** `Diff` must accept only the network change (a rename or role change of the same router is still a bug), Record writes `network_id` and the extra rows in a foreign-key-safe order, the next snapshot has the new networks, and a network the router just left can be removed. Task 1 (DB test).
2. **A draft whose Networks… change no longer applies** (the router was deleted by someone else, or the network was removed): Check reports `set_networks:<id>` in names, the stale card lists it, and `remove_change` drops it. Task 1 (Check) and Task 4 (the stale list reads it).
3. **A server cabled to two switches, or straight to an AGG or a router:** its way up names every link and follows the first; Find AGG / BB from one straight to AGG-03 is an ordinary route (not `reached_device`); Show on map picks the first link by its own port order. Tasks 2 and 3.
4. **Moving a 2U device or an HDF onto a half** is never offered (Half width disabled with its reason); a drop of one on a free half is refused by the server in names in the status line, and nothing changes. Task 5.
5. **Duplicating a half device into a full rack, or a router whose second network was removed meanwhile:** the shortfall line counts halves; a copy never sends a network that no longer exists (the server would refuse the whole batch). Task 6.

---

### Task 1: Networks… on the backend (`set_networks`, migration 014)

**Files:** `backend/internal/planning/commands.go`, `overlay.go` (Plan, steps), `delta.go`, `remove_change.go`, `labels.go`, new `networks.go` (+ `networks_test.go`); `backend/internal/persistence/record.go`, `layout.go` (draft usage) (+ tests); new `backend/migrations/014_plan_objects_networks.sql`; `api/openapi.yaml`; `frontend/src/shared/types.ts`, `shared/api.ts` (the command type only).

**Interfaces:**
- Command `{type: "set_networks", target: {id}, networkIds: string[]}`; a new `Command.NetworkIDs []string \`json:"networkIds,omitempty"\`` (only `set_networks` takes it, with a target; `payloads()` counts it).
- `planning.NetworkChange{EquipmentID string \`json:"equipmentId"\`; NetworkIDs []string \`json:"networkIds"\`}`; `Plan.NetworkChanges []NetworkChange \`json:"networkChanges,omitempty"\``: one entry per **installed** router or firewall. For a router the plan adds, the command rewrites its addition (`NetworkID` and the plan's `EquipmentNetworks` rows) and makes no entry, like a move of added equipment.
- Execute's errors: target not a router or firewall → "Only a router's or firewall's networks can be changed here."; empty list → "Tick at least one network."; unknown network → "unknown network <id>"; the same set as now → "RTR-01 is already in Network A and Network B". Setting an installed router back to its installed networks drops its entry (no line in Changes).
- Steps: change key `set_networks:<equipmentId>`, run after placements; a missing equipment uses `gone(labels, …)`. It sets `NetworkID` to the first of the list in the snapshot's network order and replaces that equipment's `EquipmentNetworks` rows with the rest.
- `Delta.Renetworked []topology.Equipment` (equipment in both whose `NetworkID` or extras changed); `Diff` allows `NetworkID` to differ only for `deviceType` router or firewall, and `diffEquipmentNetworks` returns added and removed rows of such equipment instead of an error (anything else still errors).
- Record: `writeDelta` deletes removed extra rows, `UPDATE equipment SET network_id`, then inserts added rows; the post-check counts `Renetworked`; `plan_objects` gets `("equipment", "networks", id)`. Migration 014 replaces the check with `change IN ('added','moved','removed','networks')`.
- `remove_change` with `set_networks:<id>` drops the entry; deleting the router in the same plan drops its entry too.
- Network usage (`layout.go`): a draft whose `NetworkChanges` tick the network counts as using it, naming the draft.
- openapi: the command, `Plan.networkChanges`; `types.ts`: `NetworkChange`, `Plan.networkChanges?`, the command in `PlanCommand`.

- [ ] **Step 1: failing tests.** `networks_test.go`: on the acceptance base plus an installed RTR-01 (Networks A and B), `set_networks ["net-c","net-a"]` → proposed `NetworkID` net-a, one extra net-c, one `NetworkChanges` entry; on a switch → the C3 message; `[]` → "Tick at least one network."; the same set → the "already in" message; back to A and B → no entry; on a router the plan adds → its addition changes, no entry; `Check` with the router removed from base → conflict `set_networks:<id>` naming RTR-01 from the labels; `remove_change set_networks:<id>` drops it; a plan JSON from Part 1 (no `networkChanges`) applies unchanged. `delta_test.go`: `Diff` lists RTR-01 in `Renetworked` with the rows; a switch whose `NetworkID` differs still errors. Persistence (DB): record the change → the next snapshot's `NetworksOf(RTR-01)` is A and C, `plan_objects` has `networks`, `RecordedPlansChanging(RTR-01)` lists the plan; Network B can then be removed; a draft ticking Network C makes C's usage name it.
- [ ] **Step 2:** `cd backend && go test ./internal/planning ./internal/persistence`; expected FAIL (undefined `NetworkChange`).
- [ ] **Step 3:** implement; openapi, `types.ts`, the command type.
- [ ] **Step 4:** Go tests pass; redocly lint.
- [ ] **Step 5:** checks (global list).

### Task 2: Find AGG / BB from a server (`reached_device`)

**Files:** `backend/internal/pathfinding/engine.go`, `distribution.go` (+ `distribution_test.go`); `api/openapi.yaml`; `frontend/src/shared/types.ts`.

**Interfaces:**
- `OutcomeReachedDevice = "reached_device"`; `StartOutcome.Reached string \`json:"reached,omitempty"\``: the endpoint ID of the first active port on the circuit.
- Only when the start's device has `DeviceType` server or other: a port whose circuit reaches no destination but reaches an active endpoint of another device has outcome `reached_device` with that endpoint (the first by the `reachable` order). A route or mismatch on the circuit keeps today's outcome; a switch start never gets `reached_device`.
- The reason for a search with only `reached_device` ports: "A server stops at the first active device: N port(s) reach a switch." (`distributionReason` counts the outcome); `status` stays `unreachable` (no route).
- `types.ts`: `StartOutcomeName` gains `'reached_device'`, `StartOutcome.reached?: string`.

- [ ] **Step 1: failing tests.** SRV-01 port 1 → EDGE-17 port 5: outcome `reached_device`, `reached` = EDGE-17 port 5's ID, no routes; SRV-03 cabled straight to AGG-03: `reached` route, as today; an uncabled server port: `disconnected`; an access switch whose port ends at another access switch: still `no_destination`; the reason text.
- [ ] **Step 2–4:** fail, implement, pass; lint openapi.
- [ ] **Step 5:** checks (global list).

### Task 3: a server's way up, Show on map, and the Trace page's line

**Files:** `frontend/src/features/inspector/model.ts`, `Inspector.tsx` (+ test); `features/map/endDevices.ts` (Lancast links); `app/App.tsx` (`showOnMap`); `features/trace/model.ts`, `TracePage.tsx` (+ test); `e2e/helpers.ts` (`addActiveDevices` also adds, in Rack A03, whose only free units after Part 1's devices are U9 and U10: **SRV-09**, a Network A server at U9 full width, uncabled; **SRV-04**, a Network A server on U10's **left** half (so U10's right half is free), cabled from its port 1 to the first free port of the fixture's **EDGE-22** (Network B, Rack DR01); it returns their IDs with the others); `e2e/active-devices.spec.ts`.

**Interfaces:**
- `endDeviceWayUp(hierarchies, index, id): { links: TextPiece[]; then?: TextPiece[]; firstSwitch: string } | 'not-cabled' | undefined` in `inspector/model.ts` (undefined when `id` is not a server or other device): `links` is "Connected to EDGE-17 port 5" (every `wayUp` link, ", " between them, the jack by `facetLabel`); `then` is "then EDGE-17's way up: " plus `wayUpLine` of the first link's device (none for a router, firewall or BB). The card's Way up shows `links`, then `then` muted; `'not-cabled'` shows "Not cabled: a Problem in the Inventory" in the warn colour.
- `firstActive(index, id): string | undefined` in `endDevices.ts`: for a server or other device `wayUp[0].switchId`; for a Lancast, the first active device reached by `followPort` from its endpoints in port order (front before rear); otherwise undefined.
- App's `showOnMap(id)`: an equipment for which `isOnTree` is false uses `firstActive`; with none it writes the status line of the owner's call 4 and stays.
- Trace page: a `reached_device` start renders "Reaches ", `{name: EDGE-17}`, " port ", `{name: 5}`, " (a switch). A server stops at the first active device." and **Open EDGE-17's trace** (`startTrace({mode: 'distribution', device: switchId})`), one line per reached device in place of the reason; `portOutcomes`'s counts gain `reached_device`.

- [ ] **Step 1: failing tests.** Vitest: `endDeviceWayUp` for SRV-01 → the two lines' text; for a server cabled to EDGE-17 and EDGE-18 → both links, `then` of EDGE-17; for SRV-09 → `'not-cabled'`; for EDGE-17 → undefined. `firstActive` for LC-01 → EDGE-17. The Trace model's lines for a `reached_device` result. E2E AD-07: in the helper's draft, SRV-01's Details card reads "Connected to EDGE-17 port …"; Show on map selects EDGE-17 on the tree; Find AGG / BB from SRV-01 shows "Reaches EDGE-17" and Open EDGE-17's trace lists EDGE-17's routes.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list).

### Task 4: Networks… on screen

**Files:** new `frontend/src/features/planning/NetworksForm.tsx` and `networksForm.ts` (+ test); `features/physical/PhysicalExplorer.tsx` (⋯ menu); `features/planning/summary.ts` (+ test; the stale list and `remove_change` read its keys, so they need nothing more); `e2e/active-devices.spec.ts`. The usage wording already says "devices in the draft" (Task 1 counts the router as one).

**Interfaces:**
- `networksForm(snapshot, index, equipmentId, ticked: ReadonlySet<string>): { title: TextPiece[]; intro: TextPiece[]; error?: string; canSave: boolean; command?: PlanCommand }`: the copy of the global constraints; `command` is `set_networks` with the ticked IDs in the snapshot's network order.
- The ⋯ menu shows **Networks…** above Move… only for a router or firewall and only with a current draft (`PlanEdit` present); the form is inline like Move's (`useInlineDialog`, `DiscardConfirm` when ticks changed).
- `planSummary`: each `networkChanges` entry → group **Details changed**, key `set_networks:<id>`, `parts('Changed networks: ', nm(name), ', ', nm(net1), ', ', nm(net2))`, `go` to the equipment; a router the plan adds shows its networks in its "added" line as today.

- [ ] **Step 1: failing tests.** `networksForm`: no tick → error and `canSave` false; same ticks → `canSave` false; A+C → the command with `["net-a","net-c"]`; the title and intro for a firewall say "Firewall"/"firewall's". `planSummary` for an entry → the line text and key. E2E AD-08: in a draft, RTR-01's ⋯ › Networks… untick Network B, tick Network C, Change networks → Changes lists "Changed networks: RTR-01, Network A, Network C", the tree of Network C has RTR-01 at the top, and removing the change in Changes puts it back.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list).

### Task 5: Move onto a half, and a drop on a free half

**Files:** `frontend/src/features/planning/placement.ts` (+ `movePlacement.test.ts`), `PlacementEditor.tsx`; `features/physical/drops.ts` (+ test), `RackElevation.tsx` (the free half's drop target), `PhysicalExplorer.tsx`; `app/App.tsx` (`move`); `e2e/active-devices.spec.ts`.

**Interfaces:**
- `freeHalves(snapshot, rackId, equipmentId): { unit: number; half: 'left' | 'right' }[]`: every half of the rack whose unit holds no full-width device and whose half is free, ignoring the device itself, bottom up, left before right.
- `canTakeHalf(e)`: `height === 1 && kind !== 'hdf'` (the backend's rule).
- `movePlacement(snapshot, equipmentId, rackId, unit?, half?: 'left' | 'right' | null)`: `half` given → that half; `null` → whole unit; omitted → the device's current half (today's behaviour, kept).
- `PlacementEditor`: "Now: … It keeps its cables." under the title; a **Half width** toggle (on at open for a half device; disabled with its reason when `!canTakeHalf`); on → a **To** select of `freeHalves` labelled by `unitText` + " half" ("U7 right half"), Move disabled when empty ("No free half in this rack"); off → today's Unit field. `onMove(rackId, unit, half: 'left' | 'right' | null)`.
- `DropHandlers.onMoveEquipment(equipmentId, rackId, unit?, half?)` and `dropInto(payload, rackId, unit, handlers, half?)`: the free half's button (Part 1's `rack-half-…-free`) gets `slotDrop(unit, half)`; a move drop there sends that half; a library item dropped there opens the add box like the click does (`addSession.openAt(rackId, unit, half)`).

- [ ] **Step 1: failing tests.** `freeHalves` with SRV-04 left at U10 → includes U10 right and both halves of an empty unit, not U10 left, no unit with a full device; `movePlacement(…, 'right')`, `(…, null)` and omitted; `dropInto` on a half sends the half for a move and opens the box for a new item. E2E AD-09: dragging SRV-09 onto U10's free right half moves it there (Rack A03 shows SRV-04 and SRV-09 side by side; U9 is free again); then SRV-02 ⋯ Move to another rack… → Half width → To "U9 left half" → Move: SRV-02 is on U9's left half and the heading counts the free right half as half a unit.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list).

### Task 6: Duplicate keeps the type, networks and half

**Files:** `frontend/src/features/planning/duplicate.ts` (+ `duplicate.test.ts`), `DuplicateEquipment.tsx`; `features/planning/CopyRackLayout.tsx` (its place lines through `unitText`); `e2e/duplicate.spec.ts` or `active-devices.spec.ts`.

**Interfaces:**
- `copyCommand(…, unit, overrides, half?: 'left' | 'right')` sends `deviceType`, `deviceText` (other only), `half`, and for a router or firewall `networkIds` = `networksOf(index, source)` limited to the snapshot's networks; for a server or other device the override `networkId` as for a switch (one network). Copy rack layout passes each source's half.
- `freeHalfSlots(s, rackId, n, from: { unit: number; half: 'left' | 'right' }): { slots: { unit: number; half: 'left' | 'right' }[]; shortfall: number }`: going up from the source's own unit (its other half first), each unit left then right, then wrapping from the bottom; a chosen slot counts as taken for the next. A half device's copies use it; a full device's copies use `freeUnits` as today (a unit holding a half device is taken, already true).
- The form's place line reads with `unitText` ("U7 right"); the Network field is hidden for a router or firewall, whose line says "Networks: Network A, Network B" (kept from the source).

- [ ] **Step 1: failing tests.** Duplicate RTR-01 (A, B) ×1 → `add_equipment` with `deviceType: 'router'`, `networkIds: ['net-a','net-b']`; WLC-01 (other, "Wireless controller", right half of U5) ×2 → the first copy on the next free half going up, `deviceText` kept, `half` set; `freeHalfSlots` wraps and reports the shortfall; a server copy with a network override sends that one network; Copy rack layout keeps SRV-01 on the left half. E2E AD-10: Duplicate… on SRV-04 ×1 puts the copy (its counted-up name) on U10's free right half, and Changes reads it as a Server with its half.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list).

### Task 7: the two Problems, the delete preview, What it is, and the docs

**Files:** `frontend/src/features/inventory/problems.ts` (+ test); `features/planning/deletePreview.ts` (+ test), `DeleteEquipment.tsx`; `features/inventory/manyPreview.ts` (+ test), `ManyPanes.tsx`; `features/details/model.ts` (+ test). Docs: `docs/status.md` (what runs, Now / Next, remove "2b Part 2 is not built yet"), `docs/roadmap.md` (2b done: move the entry to `docs/history/`, as way-of-work step 11 says, when the owner closes it), `docs/ui-spec.md`, `docs/architecture.md` (`set_networks`, `reached_device`), `docs/decisions.md` (the owner's four calls above, with the date), `docs/testing.md` (AD-07…AD-10), `CLAUDE.md` (planning's command list gains `set_networks`; `endDevices`' `firstActive`; `PlacementEditor`'s halves).

**Interfaces:**
- Problems, one row each, keys `end-uncabled:<id>` and `end-network:<id>`: a server or other device with no `wayUp` link → problem "Not cabled", detail its type and name; a link whose `switchId`'s `networksOf` does not contain the device's network → "Cabled into EDGE-22, a Network B switch; SRV-04 is in Network A" (the far device's type in lower case, its first network; one row per device, naming the first such link).
- `cutOffEndDevices(index, deleted: ReadonlySet<string>): string[]`: end devices not themselves deleted whose every `wayUp` link's `switchId` is in `deleted`, by name. `EquipmentDeletePreview.cutOff: string[]`; `deleteLines` adds `cutOff: TextPiece[] | undefined`: "Leaves 2 devices with no way up: " then "Server SRV-01, Wireless controller WLC-01" (type and name, ", " between) and "."; "Leaves 1 device …" for one; the confirm shows it under the cut circuits. `deleteSummary` (Delete N…) uses the same function over all the selected IDs.
- Details: `DEVICE_TEXT_FIELD` (`key: 'deviceText'`, label "What it is", `kind: 'text'`, `name: true`, required) in the equipment fields of an Other device only (`deviceType === 'other'`); `equipmentValues` adds `deviceText`. A blank is refused before sending ("What it is is required."), as the server would refuse it.

- [ ] **Step 1: failing tests.** `buildProblems` on the helper's data: SRV-09 "Not cabled", SRV-04 the Cabled into line, SRV-01 (Network A on EDGE-17 of Network A) none, a server cabled to RTR-01 (A, B) from Network B none. `cutOffEndDevices` with EDGE-17 → SRV-01 and a second server cabled only to EDGE-17, by name (and not a server also cabled to EDGE-18); the delete lines' text; Delete N… with EDGE-17 and EDGE-18 names that server too. Details: an Other device's fields include What it is and `changedFix` sends `details.deviceText`; a server's do not. E2E AD-11: Inventory › Problems lists SRV-09 "Not cabled" and SRV-04's line; Delete… on EDGE-17 in a draft says "Leaves 1 device with no way up: Server SRV-01."; Edit details on WLC-01 changes What it is to "Access point controller" and Inventory's Type reads it.
- [ ] **Step 2–4:** fail, implement, pass; the docs.
- [ ] **Step 5:** checks (global list), and the whole-branch review. 2b is then finished: merge and deploy when the owner says (**migration 014**: back up first as always; it is two-version safe).

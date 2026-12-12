# 2b, active devices: implementation plan

> **For agentic workers:** the project's way of work applies ([way-of-work.md](../way-of-work.md)): one Sonnet implementer per task, test-first, **never commit**; Opus reviews each task, and commits after the owner says. Steps use checkbox (`- [ ]`) syntax.

**Goal:** routers, firewalls, servers, other devices and Lancast media converters are entered, placed (two per unit on halves), cabled, planned, recorded, listed and traced as what they are; a router's or firewall's networks can be changed later with Networks…. A device of another type is deleted and added again (the owner, 2026-12-08: no Change type).

**Architecture:** approach B (the owner): a **device type** on the kinds that already work. Routers, firewalls, servers and other devices are kind `switch` with `deviceType`; a Lancast is kind `panel` with `deviceType: 'lancast'`. Ports, patching, faces and the trace engine stay as they are; the extra networks of a router or firewall live in their own list beside the equipment (so `topology.Equipment` stays comparable and `Diff` stays by ID); a half is a placement field. One migration, append-only. Roles stay explicit fields and are set from the type by the commands, never read from a type or a name downstream.

**Tech stack:** Go (topology, planning, persistence, pathfinding, httpapi), PostgreSQL migration 013, React + TypeScript, Vitest, Playwright lanes.

**Spec:** [roadmap.md, 2b](../roadmap.md) (the design, the owner's answers of 2026-12-08 and the demo's one change) and [the approved demo](../history/demos/active-devices-demo.html), whose eight steps are the screens.

## Global constraints

- Types: kind `switch` → `deviceType` ∈ `switch`, `router`, `firewall`, `server`, `other`; kind `panel` → `panel`, `lancast`; `hdf` and `rack_item` have none. Labels on screen: **Switch, Router, Firewall, Server**, an Other device by its **"what it is"** text (1–100 characters, `deviceText`, required for `other` and only for it), **Patch panel**, **Lancast**, HDF, and a rack item's type as today. A name is always shown with its type where a kind was shown ("Server SRV-01", never "Switch SRV-01").
- Roles: router and firewall `backbone`; server and other `access`; a switch keeps access/aggregation/backbone. Validate rejects any other pairing.
- Networks: a router or firewall has **one or more, all equal**; every other active device exactly one; passives none. Stored as `networkId` (the first by the networks' order) plus `equipmentNetworks` rows for the rest. The API never asks the client to choose a "main" network: commands take `networkIds`.
- Half: `half` ∈ `left`, `right` or empty; only with height 1 and never on an HDF. A unit holds one full-width device, or at most one left and one right. Free space counts a half as half a unit.
- Existing rows and stored plans read as `switch`/`panel`, full width, no extra networks; nothing is rewritten.
- On the tree: switches, routers and firewalls only; servers and other devices are never boxes, they are counted under the switch they are cabled to ("2 servers, 1 other device"). Lancasts are passives.
- Copy from the demo: the add box's **Half width** button (off by default; **Left \| Right**, Left first, only while both halves are free; on and fixed when the box was opened from a free half; hint lines as in the demo); "Reaches EDGE-17 port 5 (a switch)" with **Open EDGE-17's trace**; "Connected to EDGE-17 port 5"; the tree tag "Router · +1 network"; Networks…'s line "It keeps the router's ports and cables."; a Lancast's sides **Front · copper** and **Rear · fiber**; the Inventory's **Type** column in place of Kind; **Device models**.
- Every name stays `TextPiece`/`Name`/`Pieces`; feature CSS uses only `var(--…)`.
- E2E only through `npm run test:e2e:remote`, never two at once; specs import from `e2e/fixtures.ts`. The acceptance fixture is **not** changed: specs add the new devices to a draft of their own through the API (helper `addActiveDevices(request, planId)` in `e2e/helpers.ts`, Task 1). Before every handoff: `go vet ./...` and the Go tests with the database through `scripts/go-test-remote.sh ./... -count=1` (the test machine; no `-race` there, accepted; Docker is never started on the owner's Mac), `npm test`, `npm run typecheck`, `npm run build`, `npm run format:check`, the whole remote e2e.
- **Review of every task (the owner, 2026-12-08: be extra careful):** after the implementer, a separate reviewer that did not write it reads the task cold against this plan and roadmap 2b (real bugs, weakened tests, anything outside the task); the coordinator reruns every check itself and the whole remote e2e; the owner sees the findings, the fixes and the results before the commit. Before Part 1 is merged, one review of the whole branch.

## Review focus

1. **A draft saved before 2b** (overlay without the new fields) opens, checks, rebases and records after migration 013, its equipment full width, `switch`/`panel`. Task 2 has a persistence test with a stored v2 overlay JSON from today.
2. **Placements that collide on halves:** a full-width device moved into a unit with a half taken, a half into a unit with a full device, a third device into a shared unit, a 2U device with a half: each a named error ("U7 of Rack A03 has SRV-01 on its left half"), never a database error. Task 1 (Validate) and Task 2 (commands) test them.
3. **A network in use only as a router's extra network** cannot be removed, and its usage names the router; drafts that tick it count too. Task 2.
4. **A Network B access switch reaching a router of Networks A and B** is a route, never a mismatch; a Network C switch reaching it is still a mismatch. Task 3.
5. **A server cabled to two switches** is counted under both in the node's Details and adds no peer or other-network mark to either switch on the tree (Task 5); its way up, Show on map and Problems are Part 2.

## What the review of 2026-12-08 found (folded into the tasks below)

A read of the code for what this plan would break or forget:

- **"Switch" means "active" in 58 places of the frontend** (`kind === 'switch'` in 33 files) and 13 of the backend. Most stay right (a server has ports like a switch); these do not, and each is now in a task: the ↑ uplink marks run Find AGG / BB for every access switch (`paths/useUplinks.ts`) and would run it for every server (Task 5: skip end devices); the tree's walks (`map/walks.ts`, `hierarchy.ts`) chain an access switch to a server as a peer (Task 5); network usage in drafts counts `Kind == "switch" && NetworkID == id` (`persistence/layout.go`; Task 2); the delete preview names who loses its only way up and must name the servers behind a deleted switch (Part 2, as its list says).
- **Set model** (`models/SetModelDialog.tsx`, `setModelMany.ts`) would put a switch model on a server: it lists only models of the device's own type (Task 7).
- **Duplicate…** (`planning/duplicate.ts`) copies kind, role and network only: it must copy the type, what it is, all of a router's networks, and a half (a copy of a half device takes the next free half) (Task 7).
- **"U7" is written in 22 places** (Changes, the work list, the add box, Duplicate, sheets, places): one helper `unitText(e)` ("U7", "U7 left", "U7 right") in `shared/equipment.ts` is used by all of them (Task 6).
- **Saved views** in the browser may hold a Kind pill or a hidden Kind column; the view opens without it and the status line says "A saved view's Kind filter was dropped: use Type" (Task 4). Three e2e specs use Kind (Task 4).
- **What it is** of an Other device is a detail, edited with Edit details like a rack item's text (a direct fix; `topology/details.go`, `fixes`) (Task 1 for the field; the editor is Part 2, as Part 2's list and the roadmap say).
- **Two "Other"s:** a rack item "Other" (no ports, no network) and an Other device (ports, a network). The add box and the Inventory always say **Other device** for the active one (Task 7).
- **A panel stays "Panel"** on screen (today's word, 16 uses in code and e2e); a Lancast is "Lancast". My call, so nothing renamed without a reason.
- **The migration changes `rack_occupancy`'s primary key** on production data: the deploy takes a database backup first, and Task 1 tests the migration on a copy of the acceptance data with every unit full (with 2U+ devices, device models and stored pre-2b plans), plus a bad role failing with 013's opening check and rolling back. No rehearsal on a copy of real data (the owner's choice). 013 is not two-version safe: **D58** (deploy at a quiet time; going back = restore the backup).
- **Task 1's review (2026-12-08) left for later tasks:** deleting a router or firewall in a plan also removes its extra networks, `cloneSnapshot` copies `EquipmentNetworks`, and `Diff`, `writeDelta` and Record's post-check compare them (Task 2); `NetworksOf` scans all equipment, so the route and tree code build an index once per snapshot instead of calling it per device (Tasks 3 and 5); plan JSON is normalized only in `Apply`, so the plan endpoints can return added equipment without `deviceType`: `typeLabel` reads a missing type as switch or panel by kind (Task 4).
- **Pre-2b entries are deleted and added again** (no Change type): their cables go with them. The owner is told (roadmap 2b).

---

## Part 1: entering the devices right (Tasks 1–7)

### Task 1: the data (migration 013, topology, snapshot, API)

**Files:** new `backend/migrations/013_active_devices.sql`; `internal/topology/model.go`, `validate.go` (+ tests), `details.go` and `internal/fixes` (What it is as a detail); `internal/persistence/store.go` (load, insert equipment, `insertOccupancy`), `layout.go` (network usage); `internal/acceptance` untouched; `api/openapi.yaml`; `frontend/src/shared/types.ts`.

**Interfaces:**
- Migration 013: `equipment.device_type text` (backfilled `switch`/`panel` by kind, then `NOT NULL` for those kinds via a check), `equipment.device_text text`, `equipment.half text CHECK (half IN ('left','right'))`, a shape check mirroring Validate; `equipment_networks(equipment_id, network_id, PRIMARY KEY both, FKs)`; `rack_occupancy.slot text NOT NULL` (`left`/`right`): existing rows become `left` and get a `right` copy, the primary key becomes `(rack_id, unit, slot)`; a full device takes both slots, a half one. `switch_models.device_type text NOT NULL DEFAULT 'switch'` and `device_text` with their check (used by Task 7).
- `topology.Equipment`: `DeviceType string \`json:"deviceType,omitempty"\``, `DeviceText string \`json:"deviceText,omitempty"\``, `Half string \`json:"half,omitempty"\``.
- `topology.Snapshot.EquipmentNetworks []EquipmentNetwork \`json:"equipmentNetworks"\``; `EquipmentNetwork{EquipmentID, NetworkID string}`: the networks **beyond** `NetworkID`, only for routers and firewalls.
- `topology.NetworksOf(s Snapshot, id string) []string`: `NetworkID` then the extras, in the snapshot's network order. `topology.Normalize(e Equipment) Equipment`: empty `DeviceType` → `switch`/`panel` by kind (used on every load from the database and from plan JSON).
- `types.ts`: `DeviceType`, `Equipment.deviceType?`, `deviceText?`, `half?: 'left' | 'right'`, `Snapshot.equipmentNetworks: { equipmentId: string; networkId: string }[]`.

- [ ] **Step 1: failing tests.** `validate_test.go`: each type with its allowed role passes and each wrong pairing fails with a message naming the device ("RTR-01: a router is at the top: role backbone"); `other` without text fails; a router whose extra network is unknown, or equal to its `NetworkID`, fails; extras on a server fail; `half` with height 2, or on an HDF, fails; two left halves in one unit, and a full device plus a half, fail as "rack collision"; one left plus one right passes. Persistence (DB): a migrated database reads today's rows as `switch`/`panel`, full width; a router with two networks and a half pair round-trip; the database rejects a third device in a shared unit (the slot key). Network usage counts a router's extra network. Migration 013 on the acceptance data with every free unit of one rack filled keeps every row and gives each full device both slots. What it is of an Other device is fixed like a rack item's text.
- [ ] **Step 2:** run `cd backend && go test ./internal/topology ./internal/persistence`; expected FAIL.
- [ ] **Step 3:** implement the migration, the fields, `Normalize`, `NetworksOf`, Validate (occupancy keyed by unit and slot), load and insert, usage; openapi and `types.ts`.
- [ ] **Step 4:** run the Go tests and the frontend checks (nothing reads the new fields yet).
- [ ] **Step 5:** checks (global list).

### Task 2: adding with a type, networks and a half

**Files:** `internal/planning/commands.go`, `overlay.go`, `delta.go`, `labels.go`, `batch.go` (+ tests); `internal/persistence/record.go`, `plans.go`, `layout.go` (draft usage) (+ tests); `api/openapi.yaml`; `frontend/src/shared/types.ts`, `shared/api.ts` command types; `frontend/e2e/helpers.ts`, new `frontend/e2e/active-devices.spec.ts`.

**Interfaces:**
- `EquipmentInput` gains `DeviceType`, `DeviceText`, `NetworkIDs []string`, `Half`. `networkId` is still accepted for a switch; a router or firewall takes `networkIds` (one or more), every other active device one network (either form); a Lancast is `kind: "panel"`, `deviceType: "lancast"`, `portCount` = its converters (1–16).
- `PlacementInput.Half` exists for `move_equipment` (Part 2 draws it); `Diff` allows on installed equipment a placement of rack, unit **and half**, and `Record` writes `half` and the occupancy slots.
- Network usage counts drafts whose added routers or firewalls tick the network (`layout.go`'s `Kind == "switch" && NetworkID == id` becomes "any of its networks").
- E2E helper `addActiveDevices(request, planId)`: adds, in Rack A03 of the acceptance data, RTR-01 (router, Networks A and B), FW-01 (firewall), SRV-01 left and WLC-01 (other, "Wireless controller") right on one free unit, SRV-02 full width, LC-01 (Lancast, 1 converter), and the cable SRV-01 port 1 → EDGE-17's first free port; returns their IDs.

- [ ] **Step 1: failing tests.** Commands: add a router with `networkIds ["net-b","net-a"]` → `NetworkID` net-a (network order), one extra; a router with none fails "Tick at least one network."; a server with two fails; add SRV-01 left and WLC-01 right in one unit passes, a third fails naming both ("U7 of Rack A03 has SRV-01 and WLC-01"); a 2U device with a half fails; a Lancast with 2 converters has 2 positions and their bridges. Overlay: a plan JSON from today (no new fields) applies unchanged. Removal: deleting in a plan a router with an extra network removes its `equipmentNetworks` rows (Validate stays clean), and Record writes added and removed extra networks; `Diff` and Record's post-check see a change of extras. Record (DB): a recorded router with two networks and a half pair reach the database and the next snapshot; a draft that adds a router in Network B makes Network B's usage name that draft. E2E AD-01 (`active-devices.spec.ts`): the helper's draft opens and Physical's Rack A03 lists RTR-01.
- [ ] **Step 2:** run the planning and persistence tests; expected FAIL.
- [ ] **Step 3:** implement; openapi and the frontend command types.
- [ ] **Step 4:** Go tests; frontend checks.
- [ ] **Step 5:** checks (global list).

### Task 3: a route to a router of several networks

**Files:** `internal/pathfinding/distribution.go` (+ tests); the frontend's own mismatch marks: `features/map/circuitNetwork.ts`, `hierarchy.ts`'s other-network walks, `features/paths/uplinks.ts` (+ tests).

**Interfaces:**
- Mismatch rule: a destination is a route when **any** of its networks (`NetworksOf`) is the source network; `Route.DestinationNetworkID` is then the source network. The frontend's marks follow the same rule through `networksOf` (Task 4's helper is created here and reused there).

- [ ] **Step 1: failing tests.** Go: router in A and B, an access switch of B reaching it → route with destination network B; of C → mismatch. Vitest: an access switch of B cabled to RTR-01 has no other-network mark. E2E AD-02: Find AGG / BB on a Network B access switch cabled to RTR-01 lists it as a route.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list).

### Task 4: the type everywhere it is named, and the Inventory

**Files:** `shared/equipment.ts` (+ test), `shared/networks.ts` (from Task 3), `features/inventory/savedViews.ts`; every place that shows `kindLabel` (grep `kindLabel(`): inspector, Details, equipment page head, Find, Changes summary, Inventory, patching's picker, the Trace drawing; `features/inventory/columns.ts`, `rows.ts`, `query.ts` (+ tests); `features/physical/inventory.ts` (network sets); `features/networks/model.ts` (usage).

**Interfaces:**
- `typeLabel(e): string` (the labels of the global constraints; an Other device's text); `isEndDevice(e)` (server or other); `isOnTree(e)` (switch, router, firewall); `isPassiveEquipment` stays true for a Lancast (kind panel).
- `networksOf(index | snapshot, e): string[]`, the frontend twin of `topology.NetworksOf`.
- Network usage: since Task 2 a draft's count (`DraftUse.switches`) holds every active device of the network (routers by any of their networks, servers too); the refusal's wording says devices, not switches.
- Inventory: the **Type** column (`typeLabel`) replaces Kind, and its pill; the Network column and its pill are list-valued (a router under each of its networks); the header's network filter counts a router in each; U reads "7 left" for a half.

- [ ] **Step 1: failing tests.** `typeLabel` for each type; Inventory rows: RTR-01's network value is both networks and the Network B pill keeps it; the Type pill lists Router, Server, Lancast; U of a half. Find finds "Server SRV-01". A saved view holding a Kind pill opens without it and returns the status line's message. E2E AD-03: the Inventory shows the Type column and RTR-01 under the Network B filter (update the three specs that use Kind).
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list).

### Task 5: the tree

**Files:** `features/map/hierarchy.ts`, `walks.ts`, `hierarchyDetails.ts`, `hierarchyFlow.ts`, `HierarchyDrawer.tsx`, new `features/map/endDevices.ts` (+ tests); `features/paths/useUplinks.ts`.

**Interfaces:**
- `buildHierarchies`: a router or firewall is a member of **each** of its networks (in its BB column); servers and other devices are never members, and an access switch's walk that reaches one neither chains nor counts as another network.
- `endDevices(index): { behind: ReadonlyMap<switchId, EndLink[]>; wayUp: ReadonlyMap<deviceId, EndLink[]> }`, `EndLink = { deviceId; switchId; switchPort: string (endpoint ID) }`, once per snapshot: each server's or other device's first active device per walk (a switch, an AGG, a router or a firewall), in its own port order. Part 2's way up, Show on map and Problems read it too.
- The node's Details: under each switch, "2 servers, 1 other device" and their names (links). The tree box of a router or firewall carries the tag "Router · +1 network" (the count of its other networks, none when it has one).
- `useUplinks` (the ↑ marks) is off for a server or other device.
- The Node tab's chip (`HierarchyDrawer.tsx`, today `ROLE_CHIP[e.role]`) reads the type for a router or firewall (Task 4's `typeLabel`), never "BB"; found in Task 4's review (2026-12-09).

- [ ] **Step 1: failing tests.** Hierarchy: RTR-01 in A and B is a top of both trees; SRV-01 is in no tree; EDGE-17 keeps its uplinks and has no peer SRV-01. `endDevices`: a server cabled to two switches is behind both, ordered by its port; one cabled straight to AGG-03 has AGG-03. Details rows and the tag text; `useUplinks` is off for a server. E2E AD-04: the tree of Network B shows RTR-01 tagged Router; Building A's Details say "1 server".
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list).

### Task 6: Physical (halves, stripes, Lancast faces)

**Files:** `shared/equipment.ts` (`unitText`) and its 22 users (grep `U${`), `features/physical/sheets.ts`, `elevation.ts`, `RackElevation.tsx`, `RackLevel.tsx`, `NodeLevel.tsx` (mini racks), `faces.ts`, `FaceView.tsx`, `inventory.ts` (free units), `physical.css` (+ tests); `features/inventory/racks.ts` (free space).

**Interfaces:**
- `unitText(e): string`: "U7", "U7 left", "U7 right" (a taller device keeps today's text).
- `ElevationRow` gains `{ kind: 'shared'; unit: number; left?: EquipmentCell; right?: EquipmentCell }` (a missing side is a free half); `EquipmentCell` is today's equipment row fields. A unit with one half device is `shared`.
- `stripeOf(networks: readonly string[]): { colors: string[] } | { many: number }`: up to 3 colours split evenly, more is the passive grey with the text "4 networks".
- `freeUnits` counts a free half as 0.5 (the rack's heading and Inventory's Racks list).
- A Lancast's face: front plate **Front · copper**, rear plate **Rear · fiber**, one position per converter; patching and paths name the sides the same way.
- With a network chosen in the header, a router or firewall is muted only when none of its networks is the chosen one.
- A click on a free half opens the add box with Half width on and fixed (Task 7's `openAt(rackId, unit, half)`).
- **A move says where it lands** (the owner, 2026-12-09, answering Task 2's review): `move_equipment` without `half` puts the device on the whole unit (Task 2 built and tested it), so every move flow that exists today (Physical's drag, ⋯ Move to another rack…, a batch move) sends the device's **current** `half`. A half device keeps its side; moving onto another half is Part 2.

- [ ] **Step 1: failing tests.** `rackElevation` with SRV-01 left only → one `shared` row, right free; full rows unchanged; `stripeOf` for 1, 2, 3, 4 networks; `unitText`; free units 11.5 with one half used; RTR-01 (A and B) is not muted with Network B chosen; each move flow's command carries SRV-01's `half: 'left'`. E2E AD-05: Rack A03 shows SRV-01 and WLC-01 side by side with their names; RTR-01's stripe has two colours; LC-01's face shows Front · copper and Rear · fiber.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** checks (global list).

### Task 7: adding (Device models and the add box), and Part 1's docs

**Files:** `internal/persistence/models.go`, `internal/planning/models.go`, `internal/httpapi/server.go` (+ tests); `api/openapi.yaml`; `features/models/` (`model.ts`, `ModelsPage.tsx`, `ModelEditor.tsx`, `ModelPreview.tsx`, `addSwitchCommands` → `addDeviceCommands`, `SetModelDialog.tsx`, `setModelMany.ts`), `features/planning/boxModel.ts`, `AddBox.tsx`, `LibraryItems.tsx`, `addSession.ts` (+ tests); every on-screen "Switch model(s)" (grep). Docs: `docs/status.md`, `ui-spec.md`, `architecture.md` (the device type, extra networks, halves), `testing.md`, `decisions.md` (**D59**: 2b's decisions and the demo, with the owner's answer of 2026-12-09 that a move says where it lands (Task 6); D58 is 013's deploy exception), `CLAUDE.md` (the type labels, `endDevices`, `unitText`); screenshot `look.screens.spec.ts` 15-rack-halves.

**Interfaces:**
- A model has `deviceType` (default `switch`) and `deviceText` (for `other`); Lancasts have no models (the owner). The page and every label say **Device models**; the editor has a **Type** select and, for Other device, What it is.
- `addDeviceCommands(model, values)` sends `deviceType`, `deviceText`, the role from the type (a switch's from the box), `networkIds`, `half`.
- Add box: **Half width** button per the global constraints, shown only for a height-1 item that is not an HDF; with it on, How many is 1 or 2 (the two halves of one unit, left first). A router or firewall shows **Networks (at least one, all equal)** as ticks; a server or other device one network; an Other device What it is (prefilled from the model). The library's Passive group adds **Lancast** (converters 1–16, default 1). `addSession.openAt(rackId, unit, half?)`.
- Set model offers only models of the device's own type.

- [ ] **Step 1: failing tests.** Backend: a model saved with `router` round-trips; an `other` without text is refused. `boxModel`: Half width on with both halves free → `half: 'left'` by default; from a free right half → `right`, fixed; How many 2 with Half width → left and right of one unit; a router with no network ticked → the error "Tick at least one network."; Set model on SRV-01 lists only Server models. E2E AD-06: in a plan, add RTR-02 from the ISR model in Networks A and B, then a server on the right half of SRV-01's unit; both appear in Changes and in the rack.
- [ ] **Step 2–4:** fail, implement, pass; the docs.
- [ ] **Step 5:** checks (global list), and the screenshot for the owner. Part 1 is merged and deployed (migration 013: back up the database first); the owner then re-enters the routers and firewalls entered as BB switches.

## Part 2: soon after (its own plan when Part 1 is deployed)

Designed and in the demo; the plan for it is written after Part 1 lands, from these items (the review's findings included):

- **A server's way up and Show on map** (`inspector/model.ts`'s `wayUpLine`: "Connected to EDGE-17 port 5", then the switch's own way up; App's `showOnMap` selects `endDevices().wayUp[0]`; a Lancast through `walks` to its first active device).
- **Find AGG / BB from a server:** a new start outcome `reached_device` with `StartOutcome.Reached`, and the Trace page's line "Reaches EDGE-17 port 5 (a switch)" with **Open EDGE-17's trace**.
- **Networks…** on a router or firewall: the command `set_networks` (`Plan.NetworkChanges`, `Delta.Renetworked`, `Check` key `set_networks:<id>`, `remove_change`), the form with **Change networks**, the Changes line "Changed networks: RTR-01, Network A, Network B".
- **Move onto a half** (the Move form's Half width; only free halves listed) and a drop on a free half.
- **The Inventory's two Problems:** "Not cabled" and "Cabled into EDGE-22, a Network B switch; SRV-04 is in Network A".
- **Duplicate** keeps the type, what it is, all networks and the half (a copy of a half device takes the next free half).
- **The delete preview** names the servers behind a deleted switch.
- **What it is** changed with Edit details (a direct fix, like a rack item's text; the field and its check are in Task 1).

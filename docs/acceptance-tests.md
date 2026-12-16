# Acceptance and regression matrix

The behaviour cases and their IDs. Most are implemented as tests (Go, Vitest or Playwright, named by these IDs); which tests cover a finished item is in its step table in [history/implementation-plan-m1-to-p2.md](history/implementation-plan-m1-to-p2.md), and newer cases are listed with their item. Write each case as a failing test first.

The full multi-network input is [acceptance-example.md](acceptance-example.md). Build these cases against real domain/engine/repository/API behavior; do not substitute prerecorded UI result fixtures for end-to-end tests.

## M1 — Domain, identity, and atomic persistence

| ID | Scenario | Expected behavior |
| --- | --- | --- |
| D01 | Create active equipment with valid Network identity | Exactly one stable membership persists |
| D02 | Missing/unknown/multiple device membership | Reject through the chosen strict write contract; no partial save |
| D03 | Create passive panel/HDF | No exclusive device-style network membership is assigned |
| D04 | HDF has N rows | Exactly 4N subpanels, 24N positions, 48N side endpoints; structured row/column fields |
| D05 | Four-row HDF | 16 blocks, 96 positions, 192 side endpoints; generic 48-position limit does not truncate it |
| D06 | Two blocks both have position 1 | Distinct stable identities; uniqueness scoped to owner subpanel |
| D07 | Rename a chassis/subpanel | IDs, cables, bridges, and routes do not change |
| D08 | Network A/B share subpanel 3C at positions 5/2 | Both valid; no exclusive subpanel network and no shared bridge between positions |
| D09 | Duplicate same-side endpoint or second external cable | Reject occupancy conflict; opposite-side cable remains valid |
| D10 | Same endpoint twice / duplicate unordered cable | Reject independently of supplied endpoint order |
| D11 | Internal edge between different positions/subpanels or switch ports | Reject invalid continuity |
| D12 | HDF creation conflicts with rack placement | Roll back chassis, subpanels, positions, endpoints, bridges, and draft revision together |
| D13 | Row count differs from configured rack height | Preserve independent fields; validate actual height/unit bounds |
| D14 | Persist and reconnect | All stable IDs, structured layout, networks, endpoints, cables, and plan metadata survive |
| D15 | Migration from old prototype | Preserve recorded ownership and cable/endpoint identity; explicit network/plan backfill |
| D16 | Reapply migration | Idempotent version check; modification of an applied checksum is detected |

Choose and document HDF row limits and backfill inputs before encoding their exact boundary assertions. Do not treat old mockup fixture sizes as production maximums.

## M2 — Physical traversal and destination discovery

| ID | Scenario | Expected behavior |
| --- | --- | --- |
| P01 | EDGE-17 device-level Find AGG/BB | Three results: AGG-03, AGG-08, BB-01; correct source ports and actual roles |
| P02 | BB route alongside reachable AGGs | BB is not suppressed or relabeled AGG |
| P03 | AGG-15 belongs to Network A but is unconnected | Not a reachable result |
| P04 | Exact starting port 1 | Only its component/route is searched; no jump to ports 2/3 |
| P05 | More than two reachable AGGs in an extended fixture | Return them under the documented result policy; no fixed pair cap |
| P06 | BB-only reachable destination | Return BB as a valid terminal result |
| P07 | Route reaches an active endpoint | Stop that physical branch; no sibling-port transit, including AGG→BB continuation |
| P08 | Several source ports reach one destination device through different endpoints | Preserve distinguishable endpoint routes; do not silently merge source ports |
| P09 | PANEL-A front 1 ↔ rear 1 | Valid passive continuity; counted as an internal bridge |
| P10 | HDF-01 3C/5 versus 3C/2 or 3D/5 | No implied adjacency; network labels are not bridges |
| P11 | Front→rear and rear→front alternating through four passive positions | Correct order; five cables/four bridges; no two-panel limit |
| P12 | Reverse point-to-point input | Same physical continuity in reverse; cable ordering does not create direction |
| P13 | Disconnect a route cable | Route becomes unreachable with a useful stopping outcome; unrelated routes still work |
| P14 | Invalid source/destination endpoint | Stable validation/API error, not a fabricated disconnected result |
| P15 | Passive cycle / repeated visits | Bounded traversal, no infinite loops; distinguish limit/truncation from full unreachable search |
| P16 | Reached active destination belongs to another network | Exclude from matching AGG/BB results and report encountered mismatch separately |
| P17 | Unknown/unclassified circuit or source passive endpoint | Apply the explicitly chosen scope/inference contract; never invent a network from a panel name |
| P18 | Hidden, collapsed, or unloaded UI equipment lies on the route | Backend result remains correct; display scope is not graph scope |
| P19 | Same installed topology with a validated plan overlay | Same engine rules; proposed route does not appear in Installed |
| P20 | Stable results across repeated calls | AGG before BB; deterministic secondary ordering and explicit truncation when applicable |

Exact same-endpoint point-to-point behavior and passive-source network scope require an explicit API edge-case policy. The prototype permits a zero-hop point-to-point result and excludes the start equipment from aggregation targets; preserve compatibility or document a deliberate contract change.

## API, revision, and transaction checks

| ID | Scenario | Expected behavior |
| --- | --- | --- |
| A01 | Trace uses loaded topology revision | Result describes that revision; stale pinned request conflicts rather than showing unseen edits |
| A02 | Two writers use the same draft revision | One succeeds; the other gets a conflict; no lost update |
| A03 | Installed base changes under a draft | Stale base is reported; no silent replay/rebase |
| A04 | Invalid command | Domain error and unchanged persisted draft/revision |
| A05 | Malformed JSON, extra fields, extra JSON object | HTTP validation error under the documented contract |
| A06 | Missing plan/record | 404 instead of an empty fabricated topology |
| A07 | Planned snapshot versus Installed | Separate contexts; no installed mutation from proposal saves |
| A08 | Database/read failure | Truthful error state; no fallback to invented in-memory inventory |
| A09 | Old plan payload requires new metadata | Explicit version/backfill/compatibility behavior, not a half-valid overlay |

Update OpenAPI and client types with each implemented contract. Exact new command/response names are design work for M1/M2, not requirements copied from static links.

## M3 — Connected conceptual map

| ID | Scenario | Expected behavior |
| --- | --- | --- |
| C01 | Default map | Equipment and actual-cable references, not a forced inventory tree. Deleted in step 7 with the device map (D35); successor CM-09 (node cards and cable counts). Until then the spec `map` runs it on the Devices view |
| C02 | Select AGG-03 → AGG-08 → BB-01 | Highlight changes in place; all results stay available; no viewport reset. Deleted in step 7 with the device map (D35); successor CM-11 (the route lights its node cards and lines in place), `overview-trace`. |
| C03 | HDF overview | Parent name, location, capacity, shared network context; no hundreds of detached blocks. Deleted in step 7 with the device map (D35); no successor on the map (an HDF is not expanded there; its grid is PHY-08, Focus on an HDF is CM-07). |
| C04 | Selected route uses 3C/5 and 2B/3 | Only those automatic details are revealed. Deleted in step 7 with the device map (D35); no successor (facets are gone; the walk sheet, WS-01, names the positions). |
| C05 | Manual expansion plus route clearing/change | Manual detail remains; automatic detail is independently updated. Deleted in step 7 with the device map (D35); no successor (Pin on map is gone). |
| C06 | Route uses multiple positions of one HDF | Show each exact position independently, under the same parent. Deleted in step 7 with the device map (D35); no successor (same reason as C04). |
| C07 | Network A filter | Active A devices plus relevant passive infrastructure; B labels/circuits remain distinguishable where shown. Deleted in step 7 with the device map (D35); successor CM-04 and CM-09 (the selector dims nodes and never hides). |
| C08 | Network B filter | Same shared chassis, different exact positions; no active equipment with two memberships. Deleted in step 7 with the device map (D35); successor CM-04 and CM-09. |
| C09 | Cable bundle | Parallel cables between two cards are one line that keeps every real cable ID (shown in its tooltip), splits into one real line per cable, and joins again; summary anchors are never traversal vertices. The specs POL-17 and POL-18 and the `edges` unit tests went with the map. Deleted in step 7 with the device map (D35); successors CM-03 and CM-09 (one line per node pair with its real-cable count) and PHY-19 (the pair's cables listed). |
| C10 | Open/close tools | Full-page canvas dimensions/viewport remain stable; avoid permanent oversized forms. Rewritten on the overview in step 6 (`map`, "C10 opening and closing tools…") |
| C11 | Drag/pan/zoom | Local interaction state; stable node references; no per-pointer backend request. The device-card drag was deleted in step 7 with the device map (D35); successor CM-09 (a drag is sent once, at the drop, and survives a reload). |
| C12 | Save/refetch | Incremental reconciliation by IDs, not revision-keyed workspace remount. Rewritten on the overview in step 6 (`map`, "C12 saving and refetching reconcile by ID…": the node card gains the equipment, the canvas stays mounted, the viewport and positions stay) |
| C13 | Highlight and distant route | The location highlight (a site or node chosen in Explore) and a selected route reveal the objects the network filter would hide, with only the needed exact positions, and hide them again when cleared. Deleted in step 7 with the device map (D35); successor CM-11 (with Network B the route's nodes stay undimmed; an Explore highlight marks its nodes). The device-map specs POL-14, POL-16 and the Esc spec were deleted too; POL-15 (rewritten: Explore opens Focus) stays in `highlight`; P18 was rewritten on the overview (`trace-map`). |

## M4 — Physical explorer and view synchronization

| ID | Scenario | Expected behavior |
| --- | --- | --- |
| F01 | Physical Sites | Names/locations/counts and relevant trace badges; no invented floor-plan coordinates. Covered by the browser spec "F01 Sites shows names, counts and the route, with no coordinates" (`physical`), `explorerModel` and `inventory` unit tests (counts, network mix, name sort) |
| F02 | Open Main Campus | Only its three nodes, freely arranged (saved positions or the default), with cable summary lines between them that count real cables (Building A ↔ North Sub-main 3, North Sub-main ↔ Main Distribution 4); no central site card. Covered by "F02 a site shows only its nodes…" (`physical`), PHY-18 (dragging, saving once, reload, Reset layout, a failed save rolled back), PHY-19 (the line, its list, a row opens its endpoint), PHY-20 (the fit into the visible area), and the `connections` and `layout` unit tests (PHY-12, PHY-13) |
| F03 | Open Main Distribution | Only its three fixture racks; owned equipment counts; selected route marks actual involved racks. Covered by "F03 a node shows only its own racks…" (`physical`) and the `inventory` and `explorerModel` unit tests |
| F04 | Rack has a 3U HDF | One object spanning U4–U6, not three duplicate pieces of equipment. Covered by "F04 a 3U HDF is one object over U4–U6…" (`rack`) and the `elevation` unit tests |
| F05 | Conceptual endpoint → Physical | Correct site/node/rack/chassis/subpanel/position/side is opened. Covered by "F05 a conceptual endpoint opens the exact place in Physical…" (`views`: the inspector header, a Positions row, a walk sheet row) and the inspector model unit tests |
| F06 | HDF-01 3C/5 rear → front | Same position; A02/PANEL-A rear versus A03/HDF-02 2B/3 front. Covered by "F06 HDF-01 3C/5 rear…" (`equipment`), PHY-10 (`views`) and the `detail` and `equipmentModel` unit tests |
| F07 | HDF-02 2B/3 front → rear | A03/HDF-01 front versus A04/AGG-03 port 1. Covered by "F07 HDF-02 2B/3 front…" (`equipment`) |
| F08 | Inspect peer equipment and return | Same route, equipment identities, context, and useful previous view. Covered by "F08 Go to peer opens the far equipment…" (`equipment`: Back restores the exact endpoint and side) and PHY-10 and PHY-11 (`views`, rewritten on the overview in step 6: back on the overview with the same route marks, node positions and viewport) |
| F09 | Network B physical HDF grid | 3C/2 selected; 3C/5 remains visibly a separate A circuit. Covered by "PHY-08 / F09 the HDF-01 face has 16 blocks…" (`equipment`), PHY-11 (`views`), and the `equipmentModel` unit tests (state decides the color, never the network ID) |
| F10 | Standard panels/device banks | Correct local positions, terminal ports, occupancy, cable peers, and sides. Covered by the two "F10" specs, a switch bank and a standard panel (`equipment`), and the `faces` unit tests |
| F11 | Breadcrumb/back navigation | Restore context consistently; no nested modal stack. Covered by "F11 breadcrumbs and Back…" (`physical`), "F11 Installed/Plan keeps the physical location…" (`views`), and the `history`, `location` and `physicalSession` unit tests |

## M4.1 — Physical polish and the campus check

| ID | Scenario | Where it runs |
| --- | --- | --- |
| TR-01 | Walk sheet rows keep their name on one line with the icon beside it, in both views | `trail` |
| TR-02 | Endpoint labels are readable (structure, never the stored label) | `hops.test.ts` |
| TR-03 | In Physical the results panel opens as one line and its expanded walk sheet scrolls | `trail` |
| TR-04 | Retired with the route trail (D47, 2026-11-24); successor D47-02 (no trail) | — |
| TR-05, TR-06 | The trace is rerun across Installed ↔ Plan; a missing route falls back to the first with a note | `trace-switch`, `traceSession.test.ts` |
| RK-01, RK-02 | A 12U rack labels every unit; a 42U rack's U1 ends above the results panel once scrolled, at 1440×900 and 1280×720, and only the rack scrolls; faceplates per kind and their states | `faceplates`, `cabinet.test.ts` |
| PB-01 to PB-03 | Odd-over-even switch ports; one legend swatch per network; arrow keys, Home/End and Enter with one tab stop | `faceplates`, `equipmentModel.test.ts`, `faceNav.test.ts` |
| PB-04, PB-05 | The HDF is one dark chassis with 16 modules; jack sizes (44 px switch and panel, 34 px HDF) | `hdfplate` |
| PD-01, PD-02 | The port detail card draws the connection chain for a position, each box opening its place; a switch port shows its walk sheet instead | `hdfplate`, `equipmentModel.test.ts` |
| SR-01, SR-02 | Explore finds a cable by ID and a port by label, in Physical and in Conceptual | `search-sheets`, `portSearch.test.ts` |
| PR-01, PR-02 | The rack and equipment sheets download as one-page PDFs with the header, table and text layer | `search-sheets`, `sheets.test.ts` |
| SC-01 | The campus fixture validates, is deterministic and has the realistic shape (6–12 switches a node, one AGG or one pair per node and network, mostly one uplink, a few second uplinks and direct-to-BB switches, the deliberate faults) | `internal/scalefixture` (Go) |
| SC-02 | The opt-in campus run records the timings and screenshots (OV-12: topology load; first tree draw fitted; the busiest node's drawer; a Building 16 switch selected (Show on map until lit); AGG-60 selected; a sub-main HDF selected; then the site screen, node drag and save, 40-rack node, rack search, 42U rack, 32-row HDF, Trace drawer, picker search, trace on the tree, trail step, Explore, Explore cable search) | `scale` (`SCALE=1`, skipped otherwise) |
| SC-03 | Explore's search list is built once per snapshot when idle (the trace picker was removed, D47); an empty query is cheap | `lazy.test.ts`, `picker.test.ts` |
| SC-04 | Retired with the device map in step 7 (D35): `reuse.test.ts` (a route change keeps untouched cards and lines as the same objects) was deleted with it. The hierarchy and Focus project from scratch per snapshot; the HI-12 timings (SC-02) are the check now | `scale` (`SCALE=1`) |
| PHY-13 | Above 12 unsaved nodes the layout is layered by cable distance; far fewer lines cross a third card than in the grid | `connections.test.ts`, `center.test.ts` |
| — | The zoom controls are a compact box (under 60 px wide) in the map and on a site screen | `physical` |

## Explanatory paths (2026-10-14)

| ID | Scenario | Where it runs |
| --- | --- | --- |
| WS-01 | The selected route reads as a walk sheet in the results (map and Physical): place headers in order, one row per equipment with its in/out text, cables by label or short ID, "leaves …" notes, the end line, every name isolated; a row selects that equipment, its icon opens Physical | `walk-sheet`, `hops-find`, `sheet.test.ts`, `follow.test.ts` |
| WS-02 | A selected switch port in Physical shows its walk sheet instead of the chain, ending at an AGG/BB or "No cable is connected to this port."; a row opens that endpoint; a position keeps the chain. Another switch, a free end and a loop are unit-tested only (the fixture has none from a switch port) | `walk-sheet`, `equipment`, `hdfplate`, `follow.test.ts`, `sheet.test.ts` |
| WS-03 | An access switch's page lists its uplinks (AGG first, cables, via); a line selects that port; those jacks carry the uplink mark | `walk-sheet`, `uplinks.test.ts` |
| WS-04 | The inspector shows the same uplinks; a line runs Find AGG / BB from that port | `walk-sheet` |
| WS-05 | An AGG or BB page says paths end there and makes no trace request; the mismatch line is unit-tested only | `walk-sheet`, `uplinks.test.ts` |
| POL-22 and the route-view specs | Retired with the route view (D46, workbench part 3, 2026-11-22); successor the Trace page (`trace-page`: TP-01–TP-14, its PNG/PDF in TP-11) and the export header (POL-29, `export`, `exportRoute.test.ts`) | — |

## The visual pass (2026-10-15)

| ID | Scenario | Where it runs |
| --- | --- | --- |
| VP-01 | Hebrew names sit in their own `<bdi>` on cards, in the inspector, the walk sheet and the Changes drawer, and a location reads Site › Node › Rack as separate names; every summary line has pieces that read as its text | `visual-pass.recording`, `textPieces.test.ts`, `summary.test.ts` |
| VP-02 | On Physical and the equipment pages an open right drawer keeps every block clear of it, with no sideways scroll; on the map (a switch selected on the tree) and the site canvas a drawer floats and nothing moves (since workbench part 3: the dock sits beside the page, which narrows, and nothing is covered) | `visual-pass` |
| VP-03 | A 42U rack in a plan keeps rows of 32px or more (D61), scrolls inside its cabinet and labels every unit; scrolled to the bottom U1 is fully visible; on Rack A03 no name is clipped on its label strip. Rows are 26–30px by the available height | `visual-pass`, `cabinet.test.ts` |
| VP-03b | With the inspector open all 24 ports of EDGE-17 and the whole HDF grid sit inside the face card with no sideways scroll and the endpoint detail below it; without a drawer the HDF grid fills its card and every jack number is at least 11px | `visual-pass` |
| VP-04 | Forms: label above the control; a focus ring that stays inside the form; Site › Node › Rack stacked in the narrow drawer and in one row, with Equipment below, in the patching screen; submit is ink, Cancel is paper with a rule border; a form that adds an object is dashed; a library item is one card | `visual-pass` |
| VP-05 | No visible text is under 11px on the tree (EDGE-17 selected, OV-07), the site canvas, Rack A03, HDF-01's page, the HDF form in the library and the Changes drawer | `visual-pass` |
| VP-06 | A map card reads role, network and state in the paper look. Deleted in step 7 with the device map (D35); successors CM-02, CM-09 (node cards) and CM-10 (Focus cards) | `cardRole.test.ts` |
| — | No stylesheet outside `theme.css` has a colour, a font size under 11px or an uppercase transform; none uses `--purple`, `--line`, `--muted`, `--green`, `.button` or `.outline-button` (the allowlist is empty) | `theme.test.ts` |

## The conceptual map for real data (2026-10-19)

| ID | Scenario | Where it runs |
| --- | --- | --- |
| CM-01 | `GET`/`PUT`/`DELETE /api/map-layout`: round trip, last write wins, reset, a deleted node's position goes (cascade), 404 unknown node, 422 out of range or missing, 400 unknown field; no write changes the topology revision | — Retired with the overview (D39, 2026-10-27); successor HI-11 (the endpoints answer 404) |
| CM-02 | Overview cards: one per node, equipment count, tags from explicit roles, proposed dashed | — Retired with the overview (D39, 2026-10-27); successor HI-01 to HI-03, HI-09 |
| CM-03 | Pair counts equal the real cables, within and between sites; a cable inside one node is not a line | — Retired with the overview (D39, 2026-10-27); successor HI-02 (lines from real cables) |
| CM-04 | The network selector dims nodes without that network and never hides shared passive equipment | — Retired with the overview (D39, 2026-10-27); successor HI-09 (the header chooses the network) |
| CM-05 | Default arrangement is deterministic, cards never overlap, saved positions win; above 12 nodes the automatic fit keeps zoom 0.6 from the top (`overviewFit.test.ts`) | — Retired with the overview (D39, 2026-10-27); successor HI-06 (layout, fit) |
| CM-06 | The walks of EDGE-17 (the acceptance fixture): AGG-03 via PANEL-A 1, HDF-01 3C/5, HDF-02 2B/3 with their jacks, AGG-08 and BB-01 the same way; an uncabled port is no circuit; a dead end is a free end; a loop terminates | `walks.test.ts` — The Focus view was retired on 2026-10-30 (D40); successors OV-03, OV-05 |
| CM-07 | The walks of a panel and an HDF go both sides; a reserved/faulty port changes nothing (locked 6) | `walks.test.ts` — Focus retired (D40); successors OV-04, OV-05 |
| CM-08 | More than 24 neighbours group per node; +1 hop adds the next ring, never repeats, stops at 3 | — Retired with Focus (D40, 2026-10-30); none: the hops are gone |
| CM-09 | The map opens on node cards inside site frames, with the cable counts; a node opens its equipment; a drag is sent once at the drop and survives a reload; Reset arrangement; the network selector dims and never hides; a count pill is never under a card | — Retired with the overview (D39, 2026-10-27); successor HI-09 |
| CM-10 | Focus from the inspector, from Explore and from Show on map; a neighbour moves the focus; a via row opens its line's circuits; +1 hop; ‹ Hierarchy restores the hierarchy; a proposed card; no text under 11 px; a via row never covers another card | — Retired with Focus (D40, 2026-10-30); successors OV-07, OV-08 (`one-view`: the way up rows, a proposed card, no text under 11 px) |
| CM-11 | A trace lights the route's node cards and lines (overview) and cards and lines (Focus) in place; with Network B the route stays undimmed; the Route view covers and restores; Explore's highlight marks and fits once and can be cleared | — Retired with the overview (D39, 2026-10-27); successor HI-10 (`hierarchy-trace`) |
| CM-12 | Campus: overview render and Focus open timings recorded (measurements, not budgets) | — Retired with the overview (D39, 2026-10-27); successor HI-12 |

Every spec reaches equipment through Explore (`selectEquipment`, which selects it on the tree) or a card of the tree. The overview was retired on 2026-10-27 (D39) and Focus on 2026-10-30 (D40); their rows name their successors.

## The network hierarchy, phase 1 (2026-10-27)

| ID | Scenario | Where it runs |
| --- | --- | --- |
| HI-01 | Levels: BB as the top; with no BB the Top AGG rule (joined to another AGG, no access uplink); with neither no top row; roles only (a switch named "BB-x" with role `aggregation` is an AGG) | `hierarchy.test.ts` |
| HI-02 | Lines: uplink top↔mid, peer link top↔top and mid↔mid, one per pair with each circuit's links; through passive chains; "N uplink to the top" and `weak` with two tops and one reached | `hierarchy.test.ts` |
| HI-03 | Groups: joined by a peer link or by a shared switch; an AGG with no switch is its own group; Under the top; No AGG; a node under two groups (the Expansion draft); order | `hierarchy.test.ts` |
| HI-04 | Marks: chained (depth and parents, a chain of three, a loop of access switches terminates), no uplink, other network, and an AGG with no BB; one mark per switch in the stated order; a reserved or faulty port changes nothing (locked 6). Amended by D40: no "single" mark; one uplink is normal; a cable between two switches that both have an own way up counts as a second way up for both | `hierarchy.test.ts` (OV-01) |
| HI-05 | In a plan: proposed equipment card, node card and line; installed ones not proposed | `hierarchy.test.ts` |
| HI-06 | Retired as written: the top-to-bottom layout became the left-to-right one (OV-02); projection classes (`peer`, `proposed`, `on-route`, `highlighted`, `hot`), a route lights what it touches and nothing moves, an empty network | `hierarchyLayout.test.ts` (OV-02), `hierarchyFlow.test.ts`, `hierarchyFit.test.ts` |
| HI-07 | Session: the shown network (fallback to the first existing), the problem filter (a kind, all problems or none; D64 replaced Only problems), Tree \| List kept per browser, the viewport, the open nodes. Amended by D40: `back()` and the view are gone (OV-06) | `mapSession.test.ts` |
| HI-08 | Retired as written; successor OV-11: one `uplink:` row per marked switch and one per AGG with no BB; the count equals the map's | `problems.test.ts` |
| HI-09 | In the browser: Network A (BB-01; AGG-03 + AGG-08 over Building A; AGG-15 with 0 nodes) and Network B (no top row); the header choosing B redraws and fits once, All networks keeps B; Building A's drawer lists EDGE-17's uplinks with the via path; Inspector and Find AGG / BB from it; the drawer of AGG-03; "3 problems" keeping every problem (D64: the counts per kind replaced Only problems); the Expansion plan's dashed card and line; Hebrew names isolated. Amended by D40: the layout is left to right, Focus is gone | `hierarchy` |
| HI-10 | Trace and highlight on the hierarchy: the route lights its cards and lines, another route moves nothing, with Network B the route is undimmed, (Explore's highlight, Clear highlight and its Esc retired with the highlight, D47, 2026-11-24) | `hierarchy-trace` |
| D47-01 | Browser: a site or node name in Explore (on Conceptual) and in the inspector's place line opens it in Physical | `views` |
| D47-02, D47-03 | Browser: with a route selected, EDGE-17's page has no trail and no Uplinks block (the ↑ marks stay); its inspector has no Uplinks block | `walk-sheet` |
| D48-01, D48-02 | Browser: PANEL-A's page has Pairs \| Pigtails, its jacks read 1/2 … 47/48 by pigtails, the choice is shared with HDF-01; patching names a panel jack by its fibers | `hdfplate`, `patching` |
| TT-05 | Retired with the Trace tab (D49, 2026-11-24); successor D49-01 | — |
| D49-01–D49-04 | Browser: Find AGG / BB opens the Trace page on All routes; ← Back keeps the route lit with the route chip, which reopens the page, × clears it; a failed trace shows on the page; from a jack in Physical too | `trace-chip` |
| D49-05–D49-10 | Browser: the inspector is a short card (Conceptual and Physical); ⋯ History opens the History tab; ⋯ Move to another rack… in a plan (disabled in Installed); Inventory's Delete…/Disconnect… still confirm; an Explore port hit opens its jack; Edit details opens under the bar | `inspector-card` |
| HI-11 | `/api/map-layout` answers 404 like an unknown path; the client has no map-layout calls | `httpapi/server_test.go`, `src/shared/api.test.ts` |
| HI-12 | Retired as written; successor OV-12: the first tree draw (fitted), a selection to lit, opening the busiest node, the drawer of an AGG; the Problems list with its uplink rows; timings in [status.md](status.md) (measurements, not budgets) | `scale` (`SCALE=1`; with SC-02) |
| HI-13 | A direct fix renames Building A to a long Hebrew name while its drawer is open: card, frame and drawer show it isolated and cut, the drawer stays on the same card, nothing moves; the name is restored after | `hierarchy.recording` |

## Physical uses the screen (2026-11-25)

D50; [plan](history/plans/2026-11-25-physical-space.md).

| ID | Scenario | Where it runs |
| --- | --- | --- |
| D50-00 | The fit as pure functions: band counts, bands highest row first, the jack chosen for width and height with the 18px floor, ties to fewer bands, at the floor the shortest plate; free runs of 3+ units collapse in Installed only | `faceFit.test.ts`, `elevation.test.ts` |
| D50-01 | Browser: an HDF page and a switch page at 1230×760, 1440×900, 1920×1080 and 2560×1440: no jack outside its plate, no plate outside its card; the HDF's jacks are larger at 1920 than at 1230 | `face-fit` |
| D50-02 | Browser: a 12-row HDF added in a plan is drawn in 2 bands at 1920×1080, row 12 top-left; arrow keys keep the logical order across bands (7A/1 → 7A/4 → 6A/1); a 32-row HDF is in bands at 1536×864 (PB-05b) | `face-fit`, `hdfplate` |
| D50-03 | Browser: the patching screen's faces keep their sizes (32px HDF jacks, 28×30 switch jacks) | `face-fit`, `hdfplate` (PB-05) |
| D50-04 | Browser: a jack on EDGE-17 shows its card beside the face under Connects to, the dock stays closed and has no Port tab; × clears it; the column grows into the room above the path card at 1536×864 (Edit port details visible) and stays under the face at 1000px; the path card spans the face and the column; HDF-01 at 1230×760 with a jack keeps every jack in its plate | `equipment-work`, `frame` (FR-10, FR-11b) |
| D50-05 | Browser: the path card's plates are larger at 1920×1080 than at 1230×760; the last plate can be reached inside the card; a free jack leaves the card as its one line (EP-15) | `equipment-work`, `equipment-page` |
| D50-06 | Browser: Open the Trace page on the path card opens the Trace page | `equipment-work`, `trace-page` |
| D50-07 | Browser: at 1920×1080 Rack Core 01 is 300px wide beside a chosen unit (D61) with every unit in view, a free run is one row ("U9–11 · 3U free"); a click on AGG-03 shows its face beside the rack and the level stays the rack; Open page and a double-click open its page; the chosen unit is kept per rack | `rack-level`, `physicalSession.test.ts`, `cabinet.test.ts` |
| D50-08 | Browser: a jack chosen beside the rack draws the path card under the rack and the device | `rack-level` |
| D50-09 | Browser: in a plan every free unit is its own drop target; the drop specs still pass | `rack-level`, `placement`, `rack` |
| D50-10 | Browser: at 1536×864 a 52U rack of thirteen 12-row HDFs with a cabled jack chosen: the page does not scroll, the path card is in the window under the rack, the rack scrolls inside itself and keeps the chosen unit (top, then bottom) in view | `rack-level`, `faceplates` (RK-01) |

## Switch models and adding devices (2026-11-26)

D51; [plan](plans/2026-11-25-switch-models.md).

| ID | Scenario | Where it runs |
| --- | --- | --- |
| D51-00 | Models as data and pure functions: a model's limits and port-group messages (add_equipment's), CRUD never changes a revision or a draft; a port's group and a port's name as direct fixes in one batch (swap accepted, duplicate refused naming the fix); model rows and labels, stacking down from a unit, the next name, the default network, Set model's plan (Manufacturer and Model always, empty port fields and "Port n" names only, or with the tick typed values too, groups only from one group, refused when counts or groups differ, ports without positions keep one group), rename targets | Go `planning`, `persistence`, `httpapi`, `fixes`; Vitest `model`, `previewFace`, `setModelMany`, `boxModel`, `drops` |
| D51-01 | Browser: the page's address is `?view=models` (with the plan) and a reload keeps it, Back leaves the page and Forward returns to it; make a model with two groups, the preview shows 52 jacks and two captions; a name differing only in case is refused in words; delete it; renaming a model two switches carry offers to update them, and in a plan the offer has no button | `switch-models`, `switch-models.recording` |
| D51-02 | Browser: Set model on a positioned 52-port switch shows What changes and Left as typed, Apply splits the face into two groups, History lists the changes, a hand-typed speed is kept; disabled in a plan | `switch-models.recording` |
| D51-03 | Browser: Inventory, two switches selected, one with another port count: one is set, the other is listed as skipped | `switch-models.recording` |
| D51-04 | Browser: drag a model onto a free unit in a plan: the box suggests the next name and the rack's network, How many 2 adds two switches with the model's 52 ports and Model detail, Changes lists both | `add-box` |
| D51-05 | Browser: pick a 12-position panel and an HDF of 12 rows and 4U by clicking, then a unit | `add-box` |
| D51-06 | Browser: How many beyond the free units is refused in words with Add disabled; a model deleted while the box is open says "This model is gone." | `add-box` |
| D51-07 | Browser: a long Hebrew model name in the library card is isolated and cut at the end | `add-box` |
| D51-10 | Browser: Set model with **Also replace values typed by hand** ticked: a hand-typed speed and a renamed port are listed under Typed values ("replaces 2 typed values"), Apply replaces them and the line after says "replaced 2 typed values" | `switch-models.recording` |

## The frame on the left, A1 (2026-12-01)

D52; [plan](history/plans/2026-11-26-frame-left.md).

| ID | Scenario | Where it runs |
| --- | --- | --- |
| D52-00 | The pure parts: `PageHead`, `draftGone`, `pageLeft` (crumbs as pieces, the current one `aria-current`, one `h1`), the cable card's rows, no default unit on a rack (`chosenUnit`, `clearUnit`, opening a rack forgets its unit, Back keeps it), Inventory's `openCable`, the Delete draft sentence, `deletePlan`; the server deletes a draft with its rows, refuses a recorded plan (409) and an unknown one (404), and deletes a stale draft | Vitest `PageHead`, `cableRows`, `physicalSession`, `inventorySession`, `draftLost`, `api`; Go `persistence`, `httpapi` (`TestDP01`–`TestDP07`) |
| D52-01 | Browser: at 1536×864 with the dock open the tree, the rack level with a chosen unit and the equipment page have no sideways scroll and the path card is in the window | `frame` |
| D52-02 | Browser: the add box and an Inventory row menu opened beside the open dock lie inside the page; D52-02b: an add box opened with the dock closed stays inside the page when the dock opens (`usePageLeft`) | `frame`, `pageLeft.test.ts` |
| D52-03 | Browser: Changes on the rail shows the count in a plan, opens the stale changes in a stale draft, and in Installed has no count and opens the drafts list | `frame`, `changes.recording` (D52-03b) |
| D52-04 | Browser: the sites grid, a site, a node, a rack, an equipment page, Inventory, the Trace page and the models page each have one heading: the breadcrumb above one `h1`, actions on the right, the same size and left edge | `frame` |
| D52-05 | Browser: a cable line opens its card (network, both ends), Go to cable opens Inventory's Cables with that cable, Esc closes it and returns focus | `frame` |
| D52-06 | Browser: a click on EDGE-17's block in a node's mini rack opens Rack A03 with EDGE-17 chosen and in the Inspector; in a plan the block still drags to another rack | `frame` |
| D52-07 | Browser: on the site screen a click on a node card opens its racks, a 3px drag too; a 10px drag moves it and saves once; no Open racks button | `frame` |
| D52-08 | Browser: a draft with two changes is deleted from its Changes panel (Esc first keeps it) and returns to Installed; a one-change draft is deleted from Installed's draft list; both answer 404 after; recorded plans have no Delete draft | `frame` |
| D52-09 | Browser: a rack opens as the rack only (wider, no unit, no path card); a click on a unit shows it with the path card, Esc or empty space hides it, Back from its page shows it chosen again; in a plan free units stay drop targets and the box opens | `frame` |
| D52-10 | Browser: a click inside the cable card on the rack level, and inside the Connect popover in a plan, keeps the card and the chosen unit | `frame` |
| D52-11 | Browser: with a unit chosen and Explore open, typing in its search and Esc keeps the unit; the first Esc closes the dock, the second hides the unit | `frame` |
| D52-12 | Browser: deleting a draft already deleted through the API removes its row ("Draft deleted."); a draft gone or recorded elsewhere is `draftGone`'s | `frame`, `draftGone.test.ts` |
| D52-13 | Browser: Tab to a site's node card, Enter (and Space) opens its racks | `frame` |
| D52-14 | Browser: at 1536×864 a switch with a long Hebrew name keeps its face inside its card when the dock opens on its page (the plate's head never sets the plate's width) | `equipment-page` (EP-22) |

## One look and a dark theme, A2 (2026-12-02)

D52; [plan](history/plans/2026-12-01-look-and-dark.md).

| ID | Scenario | Where it runs |
| --- | --- | --- |
| D52-15 | The type roles and their values; no 26px or 11px outside jack numbers; weights 400/500/600 only, and 700 for the page title alone (D66). Browser: the page title is 24px on every page; a fitted jack number is 11–16px | `theme.test.ts`; `frame` |
| D52-16 | The demo's contrast checks in light and dark (`contrast`), every light token redefined in dark, the theme choice (`themeMode`: stored wins, then the system, junk ignored, no follow once chosen). Browser: Light \| Dark sets the theme and survives a reload; a dark system opens dark with the attribute set before the first paint; in dark the main pages' text is 4.5:1 or more | `contrast.test.ts`, `theme.test.ts`, `themeMode.test.ts`; `frame` |
| D52-17 | A PNG export in dark captures in light (`inLightTheme`, restored after an error too) | `themeMode.test.ts`; `frame` |
| D52-18 | A2b: spacing and radius values in every CSS file are tokens, named size tokens or marked hardware geometry; the checker's own test | `theme.test.ts` |
| — | Review screenshots of every view, light and dark, 1536×864 and 1920×1080, dock open and closed, long Hebrew names (opt-in: `SHOTS=1`) | `look.screens` |

## One conceptual view (2026-10-30)

Frontend only; the specs use the acceptance fixture unless said.

| ID | What | Where |
| --- | --- | --- |
| OV-01 | Marks: no "single"; the "2 uplinks" count (an AGG pair, AGG + BB, AGG + an access switch counted on both ends); "chained" only with no own way up; "AGG with no BB" | `hierarchy.test.ts` |
| OV-02 | Layout, left to right: deterministic; no overlaps; each frame is centred on its rows; an open node's height holds every row and the quiet line; the problem filter: all problems or No BB keeps the frames with an AGG that has no BB (No BB without their cards), a mark kind only the cards with that mark (D64); the first fit is the tree's width (zoom 1 to 0.6, from the top) | `hierarchyLayout.test.ts`, `hierarchyFit.test.ts`, `center.test.ts` |
| OV-03 | Selection: an access switch (its card, frame, AGGs and BBs), a chained switch (through its parent), a split node (only its own card), a card (looked up in its network), an AGG, a BB (the frames cabled to it), a panel or HDF (the switches through it; its nodes opened when there are at most 3; the network chosen), an unknown ID | `hierarchySelection.test.ts` |
| OV-04 | Cut off: one uplink is cut by its AGG; two uplinks are not cut by one of them; a passive cuts every switch whose every circuit runs through it; a chained child is cut by its parent; two switches with an own uplink each are not cut by each other; a switch under an AGG with no BB is cut by it; a switch with no way up is not listed | `hierarchySelection.test.ts` |
| OV-05 | Drawer rows: the way up as steps (port, each passive with its jack and position, device, the tops, faults, the gap texts), the cables in port order, the sentence of a passive; the pan to show a selection (a card with its frame, then the card alone) | `hierarchyDetails.test.ts`, `center.test.ts`, `hierarchyLayout.test.ts`, `hierarchyFlow.test.ts`, `walks.test.ts`; `one-view` (EDGE-17's rows) |
| OV-06 | Session: select and clear; the open nodes; nothing left of the view, the focus, the hops, `back` or the open groups | `mapSession.test.ts` |
| OV-07 | Browser: Show on map EDGE-17 from the Inspector lands on the tree with Building A open, EDGE-17 marked, AGG-03, AGG-08 and BB-01 lit and in the free canvas area, the rest dimmed, the zoom unchanged; Esc clears and keeps the viewport; a card click selects; a proposed card in a plan; no text under 11 px | `one-view` |
| OV-08 | Browser: Show on map from Inventory, Physical and Explore selects the same way; a switch of another network shows that network; HDF-01 selected lights EDGE-17's card, says how many circuits of Network A run through it and its drawer lists EDGE-17 under "Depends on it" | `one-view` |
| OV-09 | Browser: a passive chip in the way up opens the Trace page on that jack (D46); a device chip selects that device | `one-view` |
| OV-10 | No Focus anywhere: the Inspector has no Focus button, and no element has `data-view="focus"` after Show on map, Explore, Inventory or Physical | `one-view` |
| OV-11 | Problems: one `uplink:` row per marked switch and one per AGG with no BB; the count equals the map's | `problems.test.ts` |
| OV-12 | Campus measurement: the first draw (fitted), a selection to lit, opening the busiest node, the drawer of an AGG; screenshots of Building 16, AGG-60 and a sub-main HDF | `scale` (`SCALE=1`) |

**Retired by this item,** with their successors: CM-06 (OV-03, OV-05), CM-07 (OV-04, OV-05), CM-08 (none: the hops are gone), CM-10 (OV-07, OV-08). **Amended:** HI-04 (the marks), HI-06 (becomes OV-02), HI-07 (`back()` goes), HI-08 (becomes OV-11), HI-12 (becomes OV-12). The Focus cases that still hold moved to `one-view.spec.ts` in their tree form; the hops, the neighbour click, a line's circuits dialog, ‹ Hierarchy and a via row not covering a card had only Focus as their subject and were dropped.

## The inventory view (2026-10-19)

| ID | Scenario | Where it runs |
| --- | --- | --- |
| INV-01 | Rows equal the snapshot: one equipment row per equipment, one port row per endpoint (both sides of each position), one cable row per cable (never a bridge); Far end and A/B ends as separate names; a port's network from its circuit; proposed rows only in a plan. Pills, the search over hidden columns, sort (numeric, ties in natural order, flip), Group by (counts add up, empty last, folding), paging; a Hebrew name stays one isolated name; a port row opens the inspector on its port | `rows.test.ts`, `query.test.ts`, `columns.test.ts`, `model.test.ts`; `inventory` |
| INV-02 | The CSV: UTF-8 mark, header, quoting (`"`, `,`, newline, Hebrew), CRLF, exactly the visible columns and every filtered record (not the page); the downloaded file equals it | `csv.test.ts`; `inventory` |
| INV-03 | One-row commands and the ⋯ menu: Open details (a port row finds its port), Show on map selects it on the tree, Show in Physical opens the page at the port (a cable at its A end), View its ports; in a plan Delete… and Disconnect… open the inspector's confirms and Cancel changes nothing (off for a proposed row or a free port, with the reason); nothing that edits in Installed; the menu by keyboard, one at a time, Escape returns focus | `model.test.ts`; `inventory` |
| INV-04 | Open in inventory from the inspector and from the equipment page lists only that equipment's ports, with the header on All networks | `inventory` |
| INV-05 | Edit columns hides a column in the table and the CSV; the first column cannot be hidden; the choice survives a list change | `inventorySession.test.ts`; `inventory` |
| INV-06 | The header's network and the Network pill follow each other (D37), also after a list change; several networks read "N networks"; Reset filters clears both; Conceptual is unchanged | `inventorySession.test.ts`, `model.test.ts`; `inventory` |
| INV-07 | Campus: opening the view and Ports and positions, a search, a sort, Group by, scrolling a grouped list, a pill and the CSV timed (measurements, not budgets); fewer than 100 rows drawn at any time | `scale` (`SCALE=1`; with SC-02) |

Explore while the Inventory is shown (equipment and port hits open the inspector and the page stays; since D47 a site or node name opens it in Physical) and the Plan's Proposed chip run in `inventory` too.

## A more useful inventory (2026-10-20)

| ID | Scenario | Where it runs |
| --- | --- | --- |
| INV-08 | Racks: units used and free, the largest free block and Fits from the snapshot (a 4U HDF covers 4 units; a move in a plan changes them); Show in Physical opens the rack | `racks.test.ts`; `inventory-more` |
| INV-09 | Problems: each rule on a fixture made to break it (two networks on one circuit, a faulty or disabled port with a cable, an IP address twice, a switch with no serial number); stable keys; the count in the menu; a row opens its equipment | `problems.test.ts`; `inventory-more` (the fixture's switches with no serial number) |
| INV-10 | Free capacity: used and free per equipment (switch ports; panel and HDF positions by either side), the Connected pill, group counts; Connect… on a free port in a plan opens the patching screen on it | `rows.test.ts`, `model.test.ts`; `inventory-more` |
| INV-11 | Work list: one row per Changes line in order with its place (the Expansion draft: EDGE-18 added in Rack A03, then its cable to AGG-15); its CSV; a container row opens its place, a removed one has nothing to open | `workList.test.ts`; `inventory-more` |
| INV-12 | Edit details of many rows: the Missing pill; "What changes" counts; on Installed one request writes each fix and its History line with the note, all or nothing, 500 at most, a refusal naming the fix; in a plan one batch of `update_details`, off with an installed row | `bulkEdit.test.ts`; Go `fixes`, `persistence`, `httpapi`; `api.test.ts`; `inventory-more.recording` |
| INV-13 | Delete N… and Disconnect N… send one batch; the Work list and Changes list them; Undo per change; a 422 shows in the pane | `model.test.ts`, `manyPreview.test.ts`; `inventory-more.recording` |
| INV-14 | Saved views: save, replace, open (list, query, columns, header network), delete; a view whose column or value is gone; storage that throws keeps them for the session | `savedViews.test.ts`, `inventorySession.test.ts`; `inventory-more` |
| INV-15 | Cable labels: sources, label pieces (a Hebrew name in its own bdi), 16 a page, the file name; the download is a PDF with the right page count | `labels.test.ts`; `inventory-more` |
| INV-16 | Campus: Racks and Problems built and opened, Group by with counts, the Missing pill, Edit details of 500 rows, the label preview and PDF timed; 500 direct fixes in one request (measurements, not budgets) | `scale` (`SCALE=1`); Go `TestFixManyOnCampusIsMeasured` |

## Rack items (2026-11-01)

The design and its steps are in [history/plans/2026-11-01-rack-items.md](history/plans/2026-11-01-rack-items.md); the rules are D42 in [decisions.md](decisions.md).

| ID | Scenario | Where it runs |
| --- | --- | --- |
| RI-01 | `Validate`: a rack item with each type is valid; refused: no type, an unknown type, Other with no text, a text on a non-Other, a type on a switch, panel or HDF, a role other than `none`, `none` on a switch, a network, an endpoint on a rack item; it collides on units like any equipment | Go `topology/rack_item_test.go` |
| RI-02 | `add_equipment` with kind `rack_item`: added with its details and no endpoints; refused with a port count, port groups, a network or no type; a taken unit gives the usual "U… in Rack … is taken by …" | Go `planning/rack_item_test.go` |
| RI-03 | Move, delete and `remove_change` of a rack item in a plan; Check keys unchanged | Go `planning/rack_item_test.go` |
| RI-04 | Direct fix of `itemType` and `itemText` (Shelf → Other with a text; Other → UPS with `itemText: ""`; keeping the text refused; a type on a switch refused); the revision unchanged; `change_log` rows | Go `fixes`, `persistence/fix_test.go` |
| RI-05 | A recorded plan adding a rack item reads back with kind, role, type and text; migration 010 refuses a rack item without a type at the database | Go `persistence/record_test.go` (database) |
| RI-06 | HTTP: `add_equipment` of a rack item 200; a cable to it 422 with the message; `PATCH` of its type 200 | Go `httpapi/commands_v2_api_test.go`, `fix_api_test.go` |
| RI-07 | The suggested name: the format, Other's text, " 2" when taken (ignoring case), the node left out over 100 characters, Hebrew kept | `shared/rackItems.test.ts` |
| RI-08 | The Rack item form: Other needs a text; the height and the name follow until edited | `planning/rackItemForm.test.ts` |
| RI-09 | The elevation's subtitle and plate per type, `equipmentSubtitle`, the inspector's sections, `kindLabel`; a rack item is neither active nor passive | `physical/equipmentModel.test.ts`, `explorerModel.test.ts`, `inventory.test.ts`, `sheets.test.ts`, `inspector/model.test.ts`, `shared/equipment.test.ts` |
| RI-10 | Details: Type after Name, What it is only for Other, no empty type; leaving Other sends `itemText: ""`; History reads "Type: Shelf → Other" | `details/model.test.ts` |
| RI-11 | Inventory: Kind "Rack item", the Type column and pill ("Other" with its text as a name piece), Role, Ports and Missing empty; Racks counts its units as used; no Problems row | `inventory/rackItems.test.ts`, `columns.test.ts` |
| RI-12 | Texts: the Changes line ("Added UPS · <name> · Rack A03 U6–7"), the delete confirm ("It has no ports or cables."), the work list; patching never offers a rack item as a far end; Copy rack layout copies rack items, Duplicate is not offered | `planning/summary.test.ts`, `deletePreview.test.ts`, `duplicate.test.ts`, `inventory/workList.test.ts`, `patching/patching.test.ts`; `duplicate` (BK-04) |
| RI-13 | Browser, plan: drag Rack item onto a free unit of Rack A03, choose UPS, add; dashed with its plate; move it by a drag; its Changes line; record, Installed shows it; delete it in a later plan | `rack-items.recording` |
| RI-14 | Browser, Installed: the UPS opens in the inspector and on its page with "No ports", no Duplicate in a plan; the Inventory's Type pill; the cable manager's type fixed to Other "Fan tray" and History lists it | `rack-items`; `rack-items.recording` (the fix) |
| RI-15 | Browser: a rack item is not on the tree, a Find AGG / BB start or a patching far end | `rack-items` |

## Active devices, 2b part 1 (2026-12-13)

D59; [plan](plans/2026-12-08-active-devices.md). The specs add their own devices to a draft through the API (`addActiveDevices` in `e2e/helpers.ts`); the acceptance fixture is unchanged.

| ID | Proves | Where |
| --- | --- | --- |
| AD-00 | Validate and migration 013 (types and roles, a router's extra networks, halves and slots, old rows and plans read as switch or panel); the add command's rules and messages ("Tick at least one network.", "U7 of Rack A03 has SRV-01 and WLC-01"); a stored pre-2b plan opens, checks, rebases and records; extra networks through apply, delete, Diff and Record; network usage counts a router's extra network, in drafts too; a route to and from a router of several networks; device models with a Type | Go `topology`, `planning`, `persistence`, `pathfinding`, `httpapi` |
| AD-00f | `typeLabel`, `unitText`, `stripeOf`, `networksOf`, `cableNetwork`, `endDevices`, the tree's membership and selection of a router in two trees, the Inventory's Type and Network, saved views without Kind, shared elevation rows and free halves, the Lancast's side words, move placements keeping the half, the add box's halves, ticks and Lancast, Set model by type | Vitest |
| AD-01 | Browser: the helper's draft opens and Rack A03 lists RTR-01 | `active-devices` |
| AD-02 | Browser: Find AGG / BB from a Network B switch cabled to RTR-01 (A and B) lists it as a route, 0 mismatches | `active-devices` |
| AD-03 | Browser: the Inventory's Type column; RTR-01 under the Network B filter, SRV-01 not; "5 left" | `active-devices` |
| AD-04 | Browser: Network B's tree shows RTR-01 tagged Router and choosing it keeps Network B; Building A's Details say 1 server under EDGE-17 | `active-devices` |
| AD-05 | Browser: Rack A03 shows SRV-01 and WLC-01 side by side; RTR-01's stripe has two colours; LC-01's face reads Front · copper and Rear · fiber | `active-devices` |
| AD-06 | Browser: in a plan, a router from a model in Networks A and B through the add box, then a server on a free half; both in Changes and in the rack | `active-devices` |

## Active devices, 2b part 2 (2026-12-14)

D59; [plan](plans/2026-12-13-active-devices-part-2.md). `addActiveDevices` also adds SRV-09 (uncabled, U9 of Rack A03) and SRV-04 (Network A, U10 left, cabled into EDGE-22 of Network B).

| ID | Proves | Where |
| --- | --- | --- |
| AD-07g | `set_networks` on an installed router or firewall, on one the plan adds (its addition rewritten), its refusals ("Only a router's or firewall's networks can be changed here.", "Tick at least one network.", "RTR-01 is already in Network A and Network B"), back to the installed networks drops the entry, Check names one whose router or ticked network is gone, `remove_change` and deleting the router drop it, a Part 1 plan applies unchanged; `Diff` lists a renetworked router and still refuses any other network change; recorded, the next snapshot has the networks, `plan_objects` lists `networks` (migration 014) and the network left can be removed; a server's port reaches the first active device (`reached_device`), straight to an AGG or a router it is an ordinary route or mismatch, on two switches each port names its own, a server cabled only to another server or other device reaches no device (`no_destination`), an access switch ending at another switch stays `no_destination`; the cable index answers as the scan did; over HTTP `networkIds` decodes strictly, on another command and inside a batch it is 422 | Go `planning`, `persistence`, `pathfinding`, `httpapi` |
| AD-07f | `endDeviceWayUp` (links, then, not cabled), `firstActive` and `mapTarget` (a Lancast front before rear; none for a server cabled only to a server), `portText`, the Trace page's `reachedLines` (no trace button for a device the index lacks) and `stopsPhrase`, `networksForm`, the Changes and Work list lines of `networkChanges` and their count, the two server Problems, `cutOffEndDevices` and its line (also for Delete N…), What it is in Edit details and its required check | Vitest |
| AD-07 | Browser: SRV-01's card reads "Connected to EDGE-17 port …" then EDGE-17's way up; choosing it selects nothing on the tree; Show on map selects EDGE-17; Show on map on SRV-09 stays on its card and the status line says it is not cabled; Find AGG / BB from SRV-01 reads "Reaches EDGE-17 port … (a switch)" and Open EDGE-17's trace lists its routes | `active-devices` |
| AD-08 | Browser: Networks… on RTR-01 (added by the draft): its copy, Change networks off while unchanged, "Tick at least one network." with nothing ticked; Network A and C saved into its addition (no `networkChanges` entry); the tree of Network C has RTR-01 | `active-devices` |
| AD-09 | Browser: UPS-A03 (2U) dragged over U10's free right half outlines U10–11 full width in red with "U10 is taken by SRV-04", and the drop does nothing (M5d part 5); SRV-09 dragged there lands beside SRV-04; SRV-02 ⋯ Move to another rack… → Half width → To "U9 left half" → Move: SRV-02 on U9 left; the heading reads "10.5U used · 1.5U free". | `active-devices` |
| AD-10 | Browser: Duplicate… on SRV-04 ×1 puts SRV-05 on U10's free right half; Changes reads "SRV-05 · Server · Rack A03 U10 right". | `active-devices` |
| AD-11 | Browser: Problems lists SRV-09 "Not cabled" and SRV-04 "Cabled into EDGE-22, a Network B switch; SRV-04 is in Network A", SRV-01 none; Delete… of EDGE-17 says "Leaves 1 device with no way up: Server SRV-01."; What it is of WLC-01 refuses a blank, then saves and the Inventory reads it | `active-devices` |
| AD-12 | Browser: in a draft where a router took EDGE-18, the add box suggests EDGE-19 for a server in Rack A03 | `active-devices` |
| NETR-01 | Browser: Networks… on an installed router (recorded by the spec): `networkChanges` holds it, Changes lists "Changed networks: …" under Details changed, the tree of Network C has it at the top, and Undo puts it back on Networks A and B | `networks.recording` |

## M5d.4a, the Physical screens (2026-12-14)

D61 and the owner's amendments of 2026-12-14; [plan](plans/2026-12-14-m5d-4a-physical.md). Halves come from `addActiveDevices` in a draft of the spec's own; the acceptance fixture is unchanged.

| ID | Proves | Where |
| --- | --- | --- |
| PS-00f | `rackFill` and its texts, `unitText`'s one form and `unitColumnText`, `blockLines`/`blockName`/`blockFacts`, `dropZone`/`showHalves`, `roomStrip`/`stripMode`/`stripKeyTarget`/`freeRunLabel`, `sideOnDemand`/`cardShown`, `jackText`, `connectsHead`, `freeText`, `neighbourPieces`, `chainVerb`, `addSession`'s drag state, `canTakeHalf` and a drop on a half, the sheet header's revision and fill line | Vitest (`rackFill`, `blockLines`, `halfZones`, `roomStripModel`, `workSide`, `faceFit`, `cabinet`, `connectsTo`, `equipmentModel`, `explorerModel`, `sheets`, `drops`, `addSession`, `placement`, `boxModel`, `unitText` tests) |
| PS-01 | Browser: Rack A03's heading and its node card read how full it is; in a draft both count the proposed halves | `rack-fill` |
| PS-02 | Browser: every block of Rack A03 shows two lines, and the shared unit shows each half's name over its type | `rack-drawing` |
| PS-03 | Browser: at 1280×720 with a unit chosen, the path card is fully visible and the rack scrolls inside its box | `rack-drawing` |
| PS-03b | Browser: at 1280×720 the side column is on demand: a jack click opens its card over the face, Connects to opens from its button; Esc closes each and returns the focus; the path card stays in the window | `rack-drawing` |
| PS-04 | Browser: Enter on the chosen block opens its page; Enter on another chooses it | `rack-drawing` |
| PS-05 | Browser: with Network B chosen, a Network A block has no opacity below 1 | `rack-drawing` |
| PS-06 | Browser: a click anywhere on a wholly free unit (its right or left third too) opens the add box for the whole unit, lit whole, Half width off and enabled (on: Left \| Right, Left first, the side lit on the rack); a free half beside a half device opens the box on it, Half width fixed, "The other half holds SRV-02." | `rack-halves` |
| PS-07 | Browser: Enter on a free unit opens the box for the whole unit; an empty rack in a plan says how to add | `rack-halves` |
| PS-08 | Browser: a full-width 1U device dragged over a free unit outlines the whole unit and lands full width; a half device lights the half under it (split at the middle), its outline that half, and lands there; a 2U device shows no halves, its outline both units; in Installed a free unit never shows halves | `rack-halves` |
| DF-01 | Browser: a 2U switch dragged from the library outlines the 2 units it covers green; over a taken unit the outline is red with "U… is taken by {name}" (the name a piece of its own), and the drop does nothing | `drop-footprint` |
| DF-02 | Browser: a moved 2U device goes up from the unit it is dropped on: green on two free units; red where the next one is taken, and that drop does nothing | `drop-footprint` |
| DF-03 | Browser: the Copy rack layout popover stays next to its button when the page scrolls and when the window resizes | `drop-footprint` |
| PS-09 | Browser: Rack A03's level shows Building A's racks in a row, in name order, A03 current; a node of one rack has no row | `room` |
| PS-10 | Browser: the row is one Tab stop (← → Home End, Enter opens); a click on the next rack opens it; while a unit is chosen the racks are names on the heading's line, adding no height, and with the rack alone the mini racks come back | `room` |
| PS-11 | Browser: a mini rack names no 1U block and shows a long free run faintly; a node with no racks says so, with Add rack in a plan | `room` |
| PS-12 | Browser: a 32-row HDF in Pigtails at 1280×720: jacks under 26px show only the first fiber, the pair in the tooltip and the name; no jack's text overflows it | `face-polish` |
| PS-13 | Browser: Go to peer opens the far jack and moves the focus to it | `face-polish` |
| PS-13b | Browser: Go to peer from another equipment page lands the focus on a low row of a 4-row HDF, after its fit has settled | `face-polish` |
| PS-14 | Browser: ‹ › are named with the neighbour; Connects to counts devices and cables; the details line counts the free jacks of the side shown | `face-polish` |
| PS-15 | Browser: the path card shows a cable's label above its line and the other cables' IDs in grey; a click on the label opens the cable card; the Trace drawing shows no names | `path-labels` |

## M7, identity and governance (2026-12-15)

D60, D63; [plan](plans/2026-12-14-m7-identity.md). Each spec signs in through `e2e/fixtures.ts` (`pageAs`, `apiAs`; the users are in [testing.md](testing.md)) and makes its own drafts and users. The Go side: `identity` and `governance` unit tests, the database tests AP-01… of `persistence` (approval, the races of the plan's review focus 2, take-over, the audit rows, migration 015 on data from before it) and the route table test in `httpapi/routes_test.go` (every route with no cookie, a Viewer and its role). ID-07 and ID-45 (right to left) belong to M5d part 8.

| ID | Proves | Where |
| --- | --- | --- |
| ID-01 | Browser: a guest opens the sign-in page from the account circle; an empty form says "Type your username and password." and sends nothing; a wrong password shows "The username or the password is wrong." and the page stays | `signin` |
| ID-02, ID-02b | Browser: a Planner signs in where the address was, the header names her and her menu has no Users; an Admin's menu has Users, Audit and Device models, and Users opens over the view, in the address | `signin` |
| ID-03 | Browser: Settings → Dark is saved to the account; another browser signed in as the same user opens in Dark | `signin` |
| ID-04 | Browser: Sign out returns to the guest (D69) with "You signed out." in the status line; a reload is still a guest | `signin` |
| ID-05 | Browser: an Admin resets a Viewer's password: the open page turns guest within a minute (its sentence in the status line and on the sign-in page), and the next sign-in asks for a new password, then opens the frame | `signin` |
| ID-06 | Browser: Change password… with a wrong current password shows "The current password is wrong." | `signin` |
| ID-20 | Browser: a Viewer: Add, Edit details and New draft… are off with the reason; Find AGG / BB opens the Trace page; the Expansion draft opens read-only | `roles` |
| ID-21 | Browser: a Planner sees networks without Rename, Colour or Remove and with the line; Device models has no New model | `roles` |
| ID-22 | Browser: a Viewer at `/?view=users` reads the no-access sentence; the account menu has no Users or Audit | `roles` |
| ID-23 | Browser: a Planner lowered to Viewer meanwhile saves a fix: the status line says why once, and the screen turns read-only without a reload | `roles` |
| ID-30 | Browser: the Planner requests approval with a note: the banner, the status line, the Plan menu's "Waiting for approval" | `approval` |
| ID-31 | Browser: an edit of her requested draft asks first; Edit and withdraw withdraws it | `approval` |
| ID-32 | Browser: another Planner sees the requested draft read-only, and why | `approval` |
| ID-33 | Browser: the Editor sees the count, Requested drafts lists the draft, Send back needs a note and sends it back; the Planner reads "Sent back by Eden Editor: …" at her next sign-in | `approval` |
| ID-34 | Browser: the Editor records a requested draft: the card and History name both accounts | `approval.recording` |
| ID-35 | Browser: the Editor records his own draft directly, with no requester line | `approval.recording` |
| ID-36 | Browser: the Editor takes over a deactivated Planner's draft: Take over asks "Take over {draft}?" (Cancel changes nothing), then the draft is his and Take over is gone | `approval` |
| ID-37 | Browser: the owner is reactivated while "Take over {draft}?" is open: Take over shows "Quinn Planner can still work on this draft." in the dialog and turns off; after Cancel the foot offers no Take over | `approval` |
| ID-40 | Browser: Add user refuses an 11-character password and adds with 12; Audit's first line says so | `admin` |
| ID-41 | Browser: the role select makes her a Planner, with the status line | `admin` |
| ID-42 | Browser: Deactivate…: her open page turns guest, and the right password says she is deactivated | `admin` |
| ID-43 | Browser: the only Admin cannot become an Editor: the row says why and the select shows Admin again | `admin` |
| ID-44 | Browser: Audit under Direct fix names Ada Admin for EDGE-17's fix; EDGE-17 opens its History with "Ada Admin · …"; Export CSV has the line | `admin` |
| GV-01 | Browser: Guest Viewer (D69): no session opens the map; the circle says Guest (Sign in… and Settings); Add is off with "Sign in to change this." | `guest` |
| GV-02 | Browser: circle → Sign in… as a Planner: initials, Add without the lock; Sign out → Guest again, the map still shown | `guest` |
| GV-03 | Browser: Back on the sign-in page returns to the map | `guest` |

## M5d part 7, patching (2026-12-16)

[Plan](plans/2026-12-16-m5d-7-research-rest.md). The other PT cases are listed with the item in [status.md](status.md).

| ID | Proves | Where |
| --- | --- | --- |
| PT-14 | Browser: a range of 3 with the label C-201 saves C-201, C-202, C-203 and the field then offers C-204; a range with the label Uplink saves it on its first cable only and the field empties; checked in the saved plan | `patching` |

## M5–M7 — Editing, persistence, scale, and governance

- Valid rack assignment is required to save equipment (the empty-canvas preview was retired with the device map, D35).
- Diagram movement differs from an explicit physical-placement proposal; both have non-drag alternatives.
- Delete/disconnect commands and capacity/occupancy conflicts are atomic and revision checked.
- Removing a board reference does not delete infrastructure.
- Layout persistence restores coordinates without changing rack ownership; layout undo and plan undo are separate.
- Search/summary/trace behavior is measured on real generated graphs with hundreds of equipment objects and thousands/tens of thousands of cables, including dense HDFs and many starting ports.
- Approval and marking implementation complete are distinct audited actions; neither frontend optimism nor draft publication is proof of installation.
- Permissions and audit changes must preserve the physical traversal and transaction contracts.

Do not skip failing approved-behavior tests because a historical prototype asserted different UI structure. Update the characterization tests deliberately with the new contract, while retaining regression coverage for valid domain behavior.

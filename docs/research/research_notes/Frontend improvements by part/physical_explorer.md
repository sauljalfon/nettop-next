# Physical explorer: improvements (research notes, 2026-12-06)

Scope: `frontend/src/features/physical/` (sites, site canvas, node level, rack level, equipment page, faces, the jack card, Connects to, drops). Code evidence is `file:line` under `frontend/src/features/physical/` unless another path is given. Items already proposed in `docs/history/design-review-2026-11-25.md` (DR), `docs/history/ui-research-2026-11-25.md` (UR) or `docs/history/look-details-research-2026-11-26.md` (LR) are marked **already in the review** and not repeated in detail. Items already in roadmap **C2** (quieter jacks, 4px network stripe, "11–9 · 3U free", mini rack names and stripes, node-screen rack arranging) are not restated; the C2 additions below are marked **C2+**.

## Improvement list (the objective)

### Takeaway
The explorer is in good shape (real keyboard model on faces, isolated names, breadcrumbs, Front | Rear, folded free runs). The largest remaining gains are: (1) a drag that shows where an item will land and whether it fits before the drop, (2) mini racks and rack blocks that are reachable and named for keyboard and screen-reader users, (3) a rack heading that says how full the rack is, (4) consistent unit numbering, and (5) a cluster of small wording, Hebrew-isolation and ARIA fixes. Nothing below requires reopening a locked decision except where marked "needs the owner".

### Cited Findings (what the code does today)
- Node level: the mini rack is a `div role="button"` that contains clickable, draggable `span` blocks; the blocks are not focusable and have only a `title` — `NodeLevel.tsx:99-148`. Names hidden by `font-size: 0` below 9px per unit (`NodeLevel.tsx:139-140`) and in CSS by default (`physical.css:388-389`). **Already in the review** (DR §4.1, UR §8); C2 adds names on ≥2U blocks.
- Node level header line is "N equipment · X of YU used" with no free count or largest free block — `NodeLevel.tsx:92-96`.
- An empty node, with no search typed, says "No racks match." — `NodeLevel.tsx:165`.
- Rack search appears only when the node has more than 12 racks — `PhysicalExplorer.tsx:498`.
- Rack level heading meta is "42U · front elevation · <scope note>" with no used/free figure — `PhysicalExplorer.tsx:488-489`.
- Scope note joins the network name into one sentence string: `` `Complete physical inventory. ${chosen.name} selected: …` `` — `explorerModel.ts:34-42` (CLAUDE.md: "Never join names into one string for display").
- `faceMeta` also joins the network name into one string ("Switch · 24 ports · 1U · access · Network B") — `equipmentModel.ts:79-110`; shown in the rack pick head (`RackLevel.tsx:306-308`) and the equipment page details line (`EquipmentPage.tsx:200`).
- Unit numbering is written three ways: full elevation "U12" (`RackElevation.tsx:243`), compact rack "12" or "12–10" (`RackElevation.tsx:266-270, 317`), rack pick head "U10" = the bottom unit only, for a 3U device (`RackLevel.tsx:307`).
- Compact rack unit height can fall to 12px (`cabinet.ts` `COMPACT_MIN_UNIT_PX = 12`); a 1U block is then a 12px-high button whose name shows from 12px (`RackElevation.tsx:299-303`).
- Rack blocks are `<button>`s whose text is the name only when the block is ≥12px; below that the only name is `title` (`RackElevation.tsx:340, 354`); the unit position is never in the accessible name.
- Compact rack: click picks, double-click opens (`RackElevation.tsx:351-352`); the hint "Double-click a unit to open its page." is always shown (`RackElevation.tsx:391-393`). DR §4.5 already covers "double-click is hidden".
- Free unit in a plan: focusable (`tabIndex 0`) but only `Enter` with a library item already picked creates; Space does nothing; without a pick the key does nothing (`RackElevation.tsx:278-290`).
- Drag over a free unit: `dropEffect = 'copy'` for both new items and moves (`RackElevation.tsx:180-181`, `NodeLevel.tsx:63`); only the single hovered slot is highlighted (`physical.css:432-436`); the add box's unit `preview` exists only after the drop (`RackLevel.tsx:184, 293`). Occupied blocks are not drop targets.
- Free units in the full (print) elevation say "Available" only from 18px (`RackElevation.tsx:293`); free slot text is `--steel-6` on a `--steel-3` dashed border (`physical.css:702-710`). DR §4.6 already flags the contrast.
- Print sheet side notes say "A 3U HDF is one object spanning its three units." and "Teal = equipment on the selected route." (`RackElevation.tsx:399-410`) — tutorial text on a printed sheet.
- Plate width is raw px in inline style: `Math.min(count, 24) * 5` (`RackElevation.tsx:446`).
- Muted (other-network) blocks use `opacity: 0.4/0.45` (`physical.css:398-400, 463-465`), which lowers their name text contrast too.
- Face jacks: one tab stop, arrow keys, Home/End (`FaceView.tsx:57-64, 184-197`, `faceNav.ts`); jacks are `<button>`s in a plain `div` with no `role` or label (`FaceView.tsx:400-404`); the selected jack is said as the word "selected" inside `aria-label` (`equipmentModel.ts:66`), not `aria-pressed`/`aria-selected`.
- Uplink is conveyed via `aria-description` (`FaceView.tsx:246`); the far end only in `title` (`FaceView.tsx:249`; DR §4.2 already).
- Jacks a patching mark disables use the `disabled` attribute (`FaceView.tsx:232`), which removes them from focus, so their reason (`mark.note`) is never reachable by keyboard.
- Legend always lists "on the selected route" even when there is no route (`FaceView.tsx:550-552`); the doc comment still says uplinks are "marked purple" (`FaceView.tsx:95`).
- Fit floor `readable = 18` (`faceFit.ts:54`; `theme.css:219`); DR §4.3 already proposes 24px (needs the owner, D50). Pigtails stacks two `.jack-line`s at `--t-jack-fit` (min 11px) × line-height 1.1 (`physical.css:1565-1568`): two lines ≈ 24px inside an 18px jack.
- Reserved hatch is drawn in `--proposed` colour (`physical.css:1294-1300`), the same hue family as "proposed/dashed" elsewhere.
- Neighbour buttons ‹ › have `aria-label="Previous in this rack"` while the visible text is the neighbour's name (`EquipmentBar.tsx:72-90`).
- Jack card: Go to peer / Switch to rear are boxes showing only the far name and place; the verb is only in `aria-label` (`EndpointDetail.tsx:150-185`). Find AGG / BB and Show on map are 14px icon buttons (`EndpointDetail.tsx:80-95`; DR item 4 already).
- Connects to head says "N places · M cables" but each line is an equipment, not a place (`ConnectsToCard.tsx:39-43`).
- Equipment page "· N free" counts the free jacks of the side shown only, unlabelled as such (`EquipmentPage.tsx:192-201`).
- Only `?plan=` is in the URL (`app/App.tsx:201`); Physical location is session-only. **Already in the review** (DR item 2).
- Route name for the rack level and the page is recovered by regex from a display string: `trailTitle.replace(/^Route ?/, '').replace(/:$/, '')` (`PhysicalExplorer.tsx:590-591, 626-627`).

### Inferences (the improvements, big to small)

Format: **what** — today (evidence) → change → why (source/principle) — effort / impact.

**Big**

1. **Drag footprint and fit check before the drop (C2+).** Today only one slot lights on hover and a misfit is learned after the drop (`RackElevation.tsx:177-190`, `physical.css:432`). Change: keep the dragged item (kind, height) in `addSession` at `dragstart` (browsers do not expose `getData` during `dragover`), and on hover paint the whole span it would take (reuse the existing `data-preview` style), red-dashed with "Needs 2U; U11 is taken" when it does not fit, and set `dropEffect` to `move` for an existing device and `none` for a misfit. Say which unit is the anchor ("lands at U10–11"). Why: NetBox positions a device by its lowest unit and full-depth devices block both faces ([NetBox device types](https://netboxlabs.com/docs/netbox/models/dcim/devicetype/)), so the footprint, not the slot, is what matters; WCAG 3.3.1/feedback before commit; LR already gives the `copy` cursor for a library drop. Effort M / impact high (every add and move in a plan).
2. **Rack heading that answers "how full is it" (C2+).** Today "42U · front elevation" (`PhysicalExplorer.tsx:488-489`). Change: "42U · 18U used · 24U free · largest free 9U (U33–25)", the same numbers Inventory's Racks list already computes (D38). Add the same "largest free" to the node level card header (`NodeLevel.tsx:92-96`). Why: Racks with free units and largest free block are already an approved question (D38); showing it where people place equipment saves a trip. Effort S / impact high.
3. **Mini racks and rack blocks reachable and named (complements DR §4.1).** Beyond DR's "separate Open rack button": give each rack block an accessible name with its place: "EDGE-17, switch, U10–12, Network B" (`RackElevation.tsx:328-353` has none below 12px). In the compact rack add Enter = pick (exists via button) and a documented key to open the page (e.g. Enter on an already chosen unit, or Shift+Enter), so the hidden double-click has a keyboard twin. Why: WCAG 4.1.2 Name, Role, Value; WCAG 2.5.8 target size — a 12px 1U block fails 24px unless an equivalent control exists ([WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)); the ‹ › neighbour buttons on the page are such an equivalent, the rack level has none. Effort S–M / impact high for a11y.
4. **A rear view of the rack (needs the owner; touches D50/D33 rack layout).** Today the rack is "front elevation" only (`RackElevation.tsx:212`, `PhysicalExplorer.tsx:486`). Change: a Front | Rear switch on the rack level (the same `seg` control as the equipment page), drawing rear-mounted items and showing full-depth devices on both faces. Why: NetBox draws front and rear elevations and treats full-depth devices as occupying both faces ([NetBox device types](https://netboxlabs.com/docs/netbox/models/dcim/devicetype/)); Device42 moved from one consolidated rack connectivity view to separate front and back views in v15.04 ([Device42 blog search result](https://www.device42.com/blog/?p=8592)); Sunbird defines an elevation as "front and/or rear view" ([Sunbird glossary](https://www.sunbirddcim.com/glossary/rack-elevation)); RackTables stores each unit as front / interior / rear atoms ([RackTables schema](https://metacpan.org/pod/RackTables::Schema::Result::RackSpace)). Needs a mounting face/depth on equipment, which the model does not have today: data change, so a design + demo first (D30). Effort L / impact medium (only matters if rear-mounted PDUs/cable managers are common at the owner's sites; rack items D42 make this more likely).
5. **Faces as an ARIA grid, with selection and reachable disabled jacks.** Today a roving tab stop over buttons in an unlabelled `div` (`FaceView.tsx:400-404`); "selected" is a word in the label; disabled jacks drop out of focus (`FaceView.tsx:232`). Change: `role="grid"` (layout grid) with `role="row"` per bank row / HDF row and `gridcell` wrappers, an `aria-label` ("EDGE-17 ports, front"), `aria-selected` (or `aria-pressed`) on the chosen jack, `aria-disabled` instead of `disabled` so blocked jacks stay focusable and their note is read; optional Ctrl+Home/End and PageUp/PageDown to jump HDF rows/bands. Why: APG layout grids exist to "dramatically reduce the number of tab stops", one focusable element in the tab sequence, arrows move one cell, Home/End within the row, Ctrl+Home/End and PageUp/Down optional, `aria-selected` when selection is needed ([WAI-ARIA APG, Grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)). Effort M / impact medium (keyboard already works; this is the screen-reader layer).
6. **Hover/focus status line for jacks** — **already in the review** (DR §4.2). Add only: include the port state and the uplink fact in it, and drop `aria-description` (ARIA 1.3 draft attribute, uneven support — inference, verify with the target screen reader) in favour of the label.

**Medium**

7. **One way to write units: "U10–12" everywhere.** Today "U12", "12–10" and "U10" (`RackElevation.tsx:243, 317`, `RackLevel.tsx:307`). Change: a `unitRange(unit, height)` helper: "U10" for 1U, "U10–12" for taller, low to high (NetBox's position is the lowest unit, [NetBox device types](https://netboxlabs.com/docs/netbox/models/dcim/devicetype/)), used by the pick head, block names, tooltips, Inventory and the add box. Rack scale labels can stay bare numbers. Effort S / impact medium (consistency, fewer misreads during install).
8. **Free space in mini racks (C2+).** C2 adds names and stripes to blocks; add the free runs too: a faint dashed run with "9U" when ≥3U at preview scale, so a node's racks can be compared for space at a glance. Why: same D38 question as item 2. Effort S / impact medium.
9. **Muted ≠ transparent (C2+).** Other networks' blocks use opacity 0.4–0.45 (`physical.css:398, 463`), which also fades the name on the tape below 4.5:1 (inference; measure). Change: desaturate the stripe and plate (or grey them) but keep the tape label at full contrast. Why: WCAG 1.4.3 has no exception for "de-emphasised" content that is still information; D37/ui-spec: other networks "muted, never hidden". Effort S / impact medium.
10. **Pigtails at small jack sizes.** Two stacked numbers at ≥11px need ~24px; the fitted floor is 18px (`faceFit.ts:54`, `physical.css:1565-1568`). Change: in Pigtails, raise the fit floor to the two-line height (or show "9/10" on one line below ~26px). Verify on a 32-row HDF screenshot first. Ties to DR §4.3 (24px floor, needs the owner, D50). Effort S / impact medium for fiber users.
11. **Port-state hatches that do not borrow a state colour.** Reserved hatch uses `--proposed` (`physical.css:1294-1300`), the colour that also means "only in this plan". Change: neutral ink hatch for reserved, keep red only for faulty, and add a tiny glyph (R / ⊘ / !) in the corner so the state is not pattern-only at 18px. Why: WCAG 1.4.1 Use of Color — not colour alone; pattern + text is stronger ([WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)); D33 "colour only where it means something" (amber/proposed means plan). Effort S / impact medium.
12. **Jack card: show the verb.** Peer boxes show only name and place; "Go to peer" / "Switch to rear" live only in `aria-label` (`EndpointDetail.tsx:150-185`). Change: a small caption line in each box ("Other end of the cable", "Same position, rear") and let the accessible name start with the visible text. Why: WCAG 2.5.3 Label in Name ([Understanding 2.5.3](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html)). Effort S / impact medium.
13. **Neighbour buttons: label in name.** `aria-label="Previous in this rack"` hides the visible device name (`EquipmentBar.tsx:72-90`). Change to "Previous in this rack: EDGE-16" (or drop aria-label and add a visually hidden prefix). Why: WCAG 2.5.3. Effort S / impact low–medium.
14. **Neighbour racks at the rack level.** The page has ‹ › within a rack; the rack level has nothing to step to the next rack of the node. Add ‹ › rack neighbours in the rack heading (same component). Why: D08 "direct navigation", fewer trips through the breadcrumb; mirrors the page. Effort S / impact medium during installs that walk a row.
15. **Keyboard add on a free unit.** Today Enter works only after a library pick; Space is ignored (`RackElevation.tsx:285-290`). Change: Enter/Space on a free unit without a pick opens the add box with the library list at that unit (the box already exists, D51), so "drop on a unit" has a non-drag, non-library-first path. Why: WCAG 2.5.7 Dragging movements (single-pointer alternative) ([Understanding 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)); ui-spec §1 promises a non-drag way for everything dragged. Effort M / impact medium.
16. **Move within a rack by keyboard.** Moving a device to another unit is drag or ⋯ Move to another rack… (page only). Add Alt+↑/↓ on a chosen block in a plan to move it one free unit (one `move_equipment` per key-up, like DR §4.4 proposes for node cards). Effort M / impact low–medium.

**Small (wording, Hebrew, tiny visuals)**

17. **Isolate names in the scope note and face meta.** `scopeNote` and `faceMeta` join network names into strings (`explorerModel.ts:40`, `equipmentModel.ts:107`). Return `TextPiece[]` and render with `Pieces`, as `elevationSubtitlePieces` already does. Why: CLAUDE.md/D32/D33 rule; a Hebrew network name inside an English sentence can reorder the surrounding punctuation. Effort S / impact medium for Hebrew data.
18. **Empty node wording.** "No racks match." when nothing was searched (`NodeLevel.tsx:165`). Say "No racks in this node yet." plus, in a plan, the Add rack action; keep "No racks match …" for a search. Effort S.
19. **Rack search threshold.** Search appears only above 12 racks (`PhysicalExplorer.tsx:498`); a node of 8 racks with 80 devices still benefits from "find EDGE-17 here". Show it from ~4 racks or whenever the node has >30 equipment. Effort S.
20. **Print sheet notes.** Remove the tutorial lines "A 3U HDF is one object spanning its three units." / "Teal = …" from the printed rack (`RackElevation.tsx:399-410`); print the date, revision, plan name and a used/free line instead (NetBox-style sheets carry facts, not help). Effort S.
21. **Connects to head.** "N places · M cables" → "N devices · M cables" (`ConnectsToCard.tsx:39-43`): the lines are equipment. Effort S.
22. **Free count says which side.** "· 3 free" on a panel/HDF counts the shown side only (`EquipmentPage.tsx:192-201`) → "· 3 free on the front". Effort S.
23. **Legend shows only what is on the face.** "on the selected route" is always listed (`FaceView.tsx:550-552`) while states and uplink are conditional; make the route entry conditional too. Fix the stale "marked purple" comment (`FaceView.tsx:95`). Effort S.
24. **Drop effect cursor.** `dropEffect = 'copy'` also for moves (`RackElevation.tsx:181`, `NodeLevel.tsx:63`) shows a "+" cursor for a move; use `move` for `equipment:` payloads (needs the item in `addSession`, item 1). Effort S.
25. **Raw px in Plate width** (`RackElevation.tsx:446`): move to a hardware-geometry token so `theme.test.ts` style rules hold. Effort S.
26. **Route name passed as data, not parsed.** `PhysicalExplorer.tsx:590-591` recovers the route name by regex from a display string; compute `routeName` once from `route` and pass it (a device literally named "Route …" would lose its first word). Effort S / impact low (correctness).
27. **Pick head shows the network as a chip.** In the rack pick head (`RackLevel.tsx:306-308`) show the network as the same `Chip` the jack card uses, not inside the meta string (follows item 17).
28. **"Available" in the print elevation from 18px** (`RackElevation.tsx:293`) is redundant with the dashed slot; print "free" runs as "U25–U17 · 9U free" like the compact rack (C2 wording) so the sheet and the screen read the same. Effort S.

### Gaps
- I did not run the app or take screenshots (constraint), so contrast of muted blocks (item 9), the Pigtails overflow at 18px (item 10) and the 12px 1U block size (item 3) are inferred from CSS and constants; verify with `SHOTS=1` look screenshots.
- Whether the owner's racks have rear-mounted equipment (item 4) is unknown; that decides whether a rear view is worth a data change.

## How DCIM tools draw racks, elevations and port faces, and what to borrow

### Takeaway
DCIM tools converge on: unit-addressed elevations with front and rear faces, depth that can block the opposite face, device images per model for faces, reserved units as first-class rack data, and hover/path highlighting on panels. Net-Top already has the unit grid, faces from data (not images), and path highlighting; the borrowable gaps are rear faces/depth, reservations and footprint-aware placement.

### Cited Findings
- NetBox racks: height in U; "A toggle is provided to indicate whether rack units are in ascending (from the ground up) or descending order"; starting unit, descending units and mounting depth are kept on the rack model — [NetBox, Racks](https://netboxlabs.com/docs/netbox/models/dcim/rack/), [source markdown](https://raw.githubusercontent.com/netbox-community/netbox/main/docs/models/dcim/rack.md).
- NetBox device types: users "can upload illustrations of the device's front and rear panels … used to render the device in rack elevation diagrams"; a full-depth type is "considered to occupy both the front and rear faces of a rack"; non-rack-mountable types have height 0 — [NetBox, Device types](https://netboxlabs.com/docs/netbox/models/dcim/devicetype/).
- NetBox rack reservations: "Users can reserve specific units within a rack for future use"; units given as `1,3,5-7`; a required description of the purpose; a status that "does not affect device installation" — [NetBox, Rack reservations](https://netboxlabs.com/docs/netbox/models/dcim/rackreservation/).
- NetBox front ports are "pass-through ports" mapped to one or more rear-port positions on the same device — [NetBox, Front ports](https://netboxlabs.com/docs/netbox/models/dcim/frontport/).
- NetBox's default elevation unit is 22px high by 220px wide (`RACK_ELEVATION_DEFAULT_UNIT_HEIGHT/WIDTH`) — [NetBox, default values](https://raw.githubusercontent.com/netbox-community/netbox/main/docs/configuration/default-values.md).
- Device42 patch panel layout: "Hovering over any port (or device) highlights the path and displays the text for that port and its connections"; ports colour-coded; a panel connected to another panel is shown side by side; by default only devices in the same rack, with a filter to pick others — [Device42, Patch panel definitions](https://docs.device42.com/infrastructure-management/connectivity/patch-panels/patch-panel-cable-management-definitions-and-legends-2/). Separate front and back rack connectivity views since v15.04 (per search summary of [Device42 blog](https://www.device42.com/blog/?p=8592); not opened directly).
- Sunbird dcTrack: 2D and 3D rack/row elevations; an elevation is a "visual representation of the front and/or rear view of a data center rack or cabinet" — [Sunbird glossary, rack elevation](https://www.sunbirddcim.com/glossary/rack-elevation), [dcTrack features FAQ](https://www.sunbirddcim.com/sites/default/files/FB001_Sunbird_FAQ_dctrack_features_benefits_9_3_5.pdf).
- RackTables stores rack space per unit and per atom (`front`, `interior`, `rear`), with unit states A/U/T/W — [RackTables RackSpace schema](https://metacpan.org/pod/RackTables::Schema::Result::RackSpace).

### Inferences
- Borrow **reservations** as a later idea (needs the owner; it is new data): reserved units drawn hatched in the rack, with their purpose, would answer "is this free unit really free?" during multi-draft work. Today the closest is a draft that places something there.
- Borrow **front/rear/depth** only if the owner's sites mount things at the rear (item 4 above).
- Do **not** borrow device images: faces are drawn from data (D24 port groups, D51 models), which keeps every jack clickable and the dark theme consistent; images would be decoration over the same grid.
- Descending units are a per-rack setting in NetBox; the owner's HDF rule (highest row at the top, D44) suggests their racks count from the bottom, as today. Not worth a setting unless a site numbers top-down.
- The ‹ › neighbour navigation and the jack path card already exceed what Device42's hover path gives; the hover/focus status line (DR §4.2) closes the remaining gap.

### Gaps
- NetBox's documentation pages fetched did not describe the elevation SVG's rendering of reservations or utilization; NetBox's code (`dcim/svg/racks.py`) would answer it.
- No primary source found for Hyperview, Nautobot or patchmanager face drawing in this pass; Nautobot inherits NetBox's model (not verified here).

## Dense port grids: target size, labels, status beyond colour, zoom

### Takeaway
24×24 CSS px is the WCAG 2.2 AA minimum for pointer targets unless spaced or an equivalent exists; state must not rely on colour alone. The faces meet the colour rule for free vs cabled (fill vs none) and port states (hatch), but the route, the selected jack, and same-brightness networks lean on colour or thin rings (LR §4 already covers the route and network cases).

### Cited Findings
- "The size of the target for pointer inputs is at least 24 by 24 CSS pixels", except when undersized targets are spaced so a 24px circle on each does not intersect another target, or when "the function can be achieved through a different control on the same page that meets this criterion" — [WCAG 2.2, Understanding 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).
- Colour must not be the only visual means of conveying information — [WCAG 2.2, Understanding 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html).
- Dragging must have a single-pointer alternative — [WCAG 2.2, Understanding 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).

### Inferences
- The face's fitted floor of 18px with a 2px gap (`theme.css:216, 219`) fails 2.5.8 on spacing (18+2 < 24) with no equivalent control for a specific jack; DR §4.3 already proposes 24px (needs the owner, D50). A cheap equivalent: a "Go to port…" box (type "3C/5" or "Gi1/0/17") on the page, which also helps on 32-row HDFs.
- The compact rack's 12px unit minimum (`cabinet.ts`) fails 2.5.8 for 1U blocks; the equivalent-control exception is met only if items 3 and 14 land (keyboard + ‹ ›).
- Zoom: the face fits its card (D50) but there is no user zoom; browser zoom works because sizes are CSS px. A Compact | Large face toggle (each person's own choice, like Pairs | Pigtails) would cover both the 1536×864 owner screen and a tablet in the rack room. Needs the owner (D50 sizing rules).

### Gaps
- No primary-source study found on optimal port-grid sizes specifically; the 24px figure is WCAG's general minimum.

## Keyboard and screen-reader access to rack and face grids

### Takeaway
The APG layout-grid pattern matches what the face already does with keys; adding the roles, a label and `aria-selected` makes it announce as a grid with position. Racks are a single column, so a list of buttons with full names (unit range included) is enough.

### Cited Findings
- Layout grids group interactive elements to "dramatically reduce the number of tab stops"; "only one of the focusable elements contained by the grid is included in the page tab sequence"; arrows move one cell; Home/End to row ends; Ctrl+Home/End and Page Up/Down optional; `aria-selected` on the selected element when selection is needed; roles `grid` / `row` / `gridcell` — [WAI-ARIA APG, Grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/).
- Accessible name must contain the visible label text — [WCAG 2.2, Understanding 2.5.3](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html).

### Inferences
- Face: items 5 and 6 above. HDF bands: Page Up/Down = next/previous row, Ctrl+Home/End = first/last position, so a 32-row HDF is not 100+ arrow presses.
- Rack: each block button named "NAME, kind, U10–12, network"; free runs as non-interactive text in Installed, focusable buttons in a plan (item 15).
- Focus after Go to peer: the page opens on the far jack; focus should land on that jack (the roving tab stop already starts on the selected jack, `FaceView.tsx:180-182`, but nothing moves focus there on navigation; verify). DR §6.3 ("focus goes where the work is") covers the level change; this is the jack-level case.

### Gaps
- Not tested with a screen reader (constraint: no app run).

## Small things: wording, units, free space, empty racks, long and Hebrew names

### Takeaway
Most small issues are consistency: one unit format, free counts that say their scope, empty states that do not claim a search, and two places where names are joined into strings.

### Cited Findings
- Code evidence for each is in the first section (items 17–28); naming rule from CLAUDE.md ("Never join names into one string for display") and D32/D33 in `docs/decisions.md`.
- NetBox names device position by its lowest unit and treats height 0 as non-rack-mounted — [NetBox, Device types](https://netboxlabs.com/docs/netbox/models/dcim/devicetype/).

### Inferences
- Units: "U10–12" low to high everywhere a device is named; bare numbers on the scale.
- Free space: "24U free · largest 9U (U33–25)" at the rack, the node card and the mini rack (items 2 and 8).
- Empty rack: compact rack already folds 42 free units into "42–1 · 42U free"; in a plan, add one line under it: "Drop from the library, or pick an item and press Enter on a unit." (also answers item 15's discoverability).
- Long/Hebrew names: rack tapes and titles already use `Name`/`name-cut`; the two string joins (item 17) are the remaining leaks.

### Gaps
- Real Hebrew site/network names were not available to test reordering; the risk is inferred from the bidi rules the project already documents (LR §3).

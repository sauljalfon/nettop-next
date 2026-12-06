# Trace page and path explanation: improvements (research notes, 2026-12-06)

Scope: `frontend/src/features/trace/` (TracePage, TraceDrawing, TraceCanvas, model, page, zoom, RouteChip), `frontend/src/features/paths/` (PathBar, PathPlates, CableCard, cableRows, pathLine, follow, sheet, uplinks, useUplinks), `frontend/src/features/map/exportRoute.ts`. All paths below are relative to `frontend/src/features/`. Code was read on branch `networks-c1` (2026-12-06); nothing was run.

Earlier research already covers some of this. Overlaps are marked **[already in the review]** with the source: DR = `docs/history/design-review-2026-11-25.md` §5, UR = `docs/history/ui-research-2026-11-25.md` §9 and §12, LD = `docs/history/look-details-research-2026-11-26.md`. Ideas that would reopen a decision are marked **needs the owner (Dnn)**.

## What to improve, ranked big to small (the objective)

### Takeaway
The biggest gaps are in the exported and printed output, not the screen. Four things stand out. All routes exports carry the wrong header. The walk table, the main field document, shows cable IDs instead of cable labels and cannot open the cable card. Hebrew names come out as "?" or vanish in the PDF text layer and the file names. And a long route prints as one very wide, tiny strip. After those come a text/CSV form of the walk (Copy as text is already in DR), a better no-route state, partial sharing marks ("on 2 of 3") that also feed roadmap B, and a set of small wording, pluralisation and keyboard fixes.

### Cited Findings (code evidence)
- **All routes export uses one route's header and file name.** `TracePage.tsx:140-168` takes `picked.route` for `start`/`end`, the header and the file name even when `view === 'all'` and the drawing (`drawingEl`) holds every route. The PDF in All routes has no walk either, because the walk is only rendered in One route (`TracePage.tsx:515-529`, `152-155`). — `trace/TracePage.tsx`
- **The walk's cable rows show the cable ID, not its label, and are not buttons.** `TracePage.tsx:743-763` renders `cable <linkId>` as plain mono text. `WalkRow` carries only `linkId`/`networkId` (`trace/model.ts:256`). The drawing's cable lines do open the cable card (`paths/PathPlates.tsx:86-116`), so the table and the drawing disagree. — `trace/TracePage.tsx`, `trace/model.ts`
- **The cable card's ends use the raw port label, not the plate's jack name.** `paths/cableRows.ts:37` sets `port: p?.label`, while plates and the walk use `jackName` (`paths/PathPlates.tsx:25-45`): HDF pairs/fibers plus side, panel pigtail numbering. An HDF position can therefore read differently on the card than on the plate it was opened from. The ends are also plain text with no place (rack) and no "Open" (`paths/CableCard.tsx:108-119`).
- **The cable data has only label, status and notes.** `shared/types.ts:60-64` (`CableDetails`), so the card cannot show type, colour or length. — `shared/types.ts`
- **The PDF text layer replaces every non-ASCII character with "?".** `map/exportRoute.ts:51-57` (`pdfText`), so a Hebrew equipment name becomes "????" in the searchable layer. **File names drop non-ASCII entirely:** `exportRoute.ts:65-67` keeps only `[A-Za-z0-9]`, so a route between Hebrew-named devices downloads as roughly `route-1-1.png`.
- **The export header is drawn on canvas with no width limit and no direction.** `exportRoute.ts:141-160` calls `fillText(header.title, …)` with no `maxWidth`. The image is at least 520 CSS px wide (`EXPORT.minWidth`, `exportRoute.ts:10`), so a long title on a short route can run off the edge. `ctx.direction` is never set for RTL names.
- **The export is one page of arbitrary pixel size.** `exportRoute.ts:230-235` makes a jsPDF page `[layout.width, layout.height]` px. The PNG ratio drops when a side would pass 8000 px (`exportRoute.ts:13`, `117`). A 10-hop route is one long horizontal strip, so it prints small on A4/Letter. There is no `@media print` in `trace/trace.css` or `paths/pathBar.css` (grep found none).
- **The PDF is an image plus the invisible header text.** The walk table is rasterised (`exportRoute.ts:236-250`), so the PDF cannot be searched for a port or cable, and it has no alt text.
- **"1 ports" pluralisation bug.** `TracePage.tsx:691, 697, 703` print `{counts.x} ports` with no singular. The ports that found nothing appear only as counts, never named (`trace/model.ts:201-206`).
- **The no-route state says the same thing twice and gives no next step.** The list shows `result.reason || 'No route found.'` (`TracePage.tsx:271-275`). The main area then shows "Nothing to draw: this trace found no route and no mismatch." (`TracePage.tsx:531-538`).
- **No sign that a trace is re-running.** `pending` is shown only when there is no result yet (`TracePage.tsx:197-201`). A refetch with an old result on screen shows nothing.
- **The walk's note column shows raw tokens.** `walkRows` produces `'start' | 'bridge' | 'end'` (`trace/model.ts:254`), printed as-is (`TracePage.tsx:792`). "bridge" is internal jargon for "passes through".
- **The walk's Open buttons all have the same name.** Each row's button is just "Open" (`TracePage.tsx:794-802`), so a screen reader hears "Open, Open, Open…".
- **Words differ between the path card and the Trace page.** The path card says "N cables · M places" (`paths/PathBar.tsx:107-115`), the Trace page "5 equipment" and "3 racks in 3 nodes" (`trace/page.ts:47-59`), and the older sheet "passives" (`paths/sheet.ts:77-88`).
- **The path card's empty line ignores the selected free jack.** `PathBar.tsx:82-94` shows "Select a cabled jack on the face…" both when no jack is selected and when a free jack is (`cables === 0`).
- **Cable buttons are named by ID.** `PathPlates.tsx:94` gives `aria-label={`Cable ${linkId}`}`, even when the cable has a human label.
- **Sharing is all-or-nothing.** `sharedEquipment` (`trace/model.ts:238-245`) marks only equipment on every route and leaves out each line's first and last plate. With three routes, a panel on two of them is not marked at all, and two routes ending at the same AGG are never marked shared.
- **Mismatches are left out of All routes** (`TracePage.tsx:363-364`, "the mismatches are left out"). The meta line says so, but they cannot be seen side by side with the routes.
- **The route chip ignores a mismatch chosen on the page.** It always uses `result.routes[routeIndex]` (`trace/RouteChip.tsx:14`), while the page's chosen mismatch is local state (`TracePage.tsx:93`). It also gives no count ("1 of 3").
- **The zoom has buttons and ⌘/Ctrl+wheel only** (`trace/TraceCanvas.tsx:129-166`, `75-85`): no + / − / 0 keys. Fit has no pressed state, and "⛶ Picture only" leans on a glyph.
- **`uplinkLines` uses the raw endpoint label** (`paths/uplinks.ts:32`), while the rest of the page uses `facetLabel`/`jackName`. HDF positions can read differently in the ↑ uplink marks.
- **Leftover "Port to port"** chip at `TracePage.tsx:858-860` **[already in the review: DR §5.3, also in the roadmap backlog]**.

### Inferences: the improvement list

Each entry gives what is there today, the change, why, effort (S/M/L) and impact (H/M/L).

**Big**

1. **Fix the All routes export (bug).** *Today:* the header and file name name one route, and there is no walk (evidence above). *Change:* in All routes, the title is "All routes from EDGE-17 · 3 routes". Each route's head is captured with its drawing (it already sits in `drawingEl` as `.lbl`). The file is `routes-<switch>.pdf`. The PDF adds one walk per route, or one combined walk table grouped by route. *Why:* an export must say what it shows. A printed sheet whose header claims one route while it shows three misleads in the field. *Effort:* S (header) to M (walks). *Impact:* H.

2. **The walk names cables by their label and opens the cable card.** *Today:* the ID only, plain text. *Change:* show the label (ID as secondary mono text when they differ, as `CableCard.tsx:84-91` already does), and make the row a button that opens the same `CableCard`. *Why:* TIA-606 asks for an identifier at both ends of every cable, linked to a record ([Brady, TIA-606-C summary](https://www.bradyid.com/resources/tia-606-c-cable-labeling-standards)). The label on the physical cable is what a technician matches, not our internal ID. NetBox's trace links each cable segment to its record ([NetBox `CableTraceSVG` source](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/dcim/svg/cables.py)). *Effort:* S. *Impact:* H.

3. **A printable route sheet (vertical layout, real page size).** *Today:* the PDF is a single page sized to the strip, and there is no print CSS. *Change:* add a "Print sheet" layout that runs the plates top to bottom (each node frame a block), with the walk table under it, on A4 or Letter (`@page { size: A4 portrait }`), breaking pages between node frames. A header on each page carries start → end, network, Installed/Proposed with the plan name, the date, the installed revision and "page n of m". *Why:* NetBox draws its trace top to bottom, which fits a page ([NetBox `CableTraceSVG` source](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/dcim/svg/cables.py)). netTerrain sells its Circuit Layout Record as a "one-page view" of a circuit, with a map-level path on top and each node's hierarchy as text below ([Graphical Networks, CLR](https://graphicalnetworks.com/?p=18415)). Named page sizes and `landscape` in `@page` are Baseline 2024 ([MDN, @page size](https://developer.mozilla.org/en-US/docs/Web/CSS/@page/size)). *Note:* D46 fixed the drawing's direction on screen (left to right like the jack's path, D45). A different layout for print only does not change the screen, but **needs the owner (D45/D46)** if it should also appear on screen. *Effort:* M–L. *Impact:* H for field use.

4. **A real text PDF, and text forms of the route.** *Today:* the walk is rasterised, and the text layer holds the header only, in ASCII. *Change:* (a) write the walk table into the PDF as text (jsPDF text, or an autotable-style plugin) rather than as a picture, with a Unicode font so Hebrew stays Hebrew. (b) Add **Copy as text** (the ui-spec/architecture text form, `docs/architecture.md:72`) **[already in the review: DR §5.1]**. New on top of that: add **Download CSV** of the walk (step, equipment, place, arrives, leaves, cable label, network), one row per step, for spreadsheets and work orders. *Why:* WCAG treats images of text as a last resort, and complex figures need a nearby text alternative ([W3C, Understanding 1.4.9](https://www.w3.org/WAI/WCAG21/Understanding/images-of-text-no-exception.html); [W3C PDF1](https://www.w3.org/WAI/WCAG22/Techniques/pdf/PDF1)). A scanned-like PDF "lacks real text" ([W3C PDF7](https://www.w3.org/TR/2014/NOTE-WCAG20-TECHS-20140311/PDF7)). *Effort:* M. *Impact:* H (searchable sheets, tickets, Hebrew names intact).

5. **Hebrew-safe exports.** *Today:* "?" in the PDF text, names stripped from file names, no canvas direction. *Change:* keep Unicode letters in file names (`\p{L}\p{N}`, falling back to the equipment ID only when empty), embed a font with Hebrew glyphs for the PDF text, and draw the header title per piece with `ctx.direction` from `nameDir` (the same rule as `Name`/`bdi`, CLAUDE.md "Never join names"). Also pass `maxWidth`, or wrap, so a long title never runs off the image. *Why:* the project's rule is that names keep their own direction (D32 family, `shared/ui/Name`). The export is the one place where names are joined into a single string. *Effort:* S–M. *Impact:* M–H (real names are Hebrew).

6. **Partial sharing marks ("on 2 of 3"), the basis for roadmap B.** *Today:* only equipment on all routes, ends excluded. *Change:* count, for each equipment, how many routes pass it. Mark the plate with an amber tag "on 2 of 3" from two routes up. List the shared points in the callout sorted by count, and include a shared end AGG ("all 3 end at AGG-03": a single point of failure for the switch's uplinks). *Why:* the amber outline today means "on all", so a panel that carries two of three uplinks (a real risk) is unmarked. UR §9 / item 7 already proposes the amber tag "on all 3" **[already in the review: the tag]**. The new part is counting partial sharing and the ends. Roadmap B plans "plates both pass are marked 'on both'" for two uplinks, and this generalises it to N. *Effort:* S (model) + S (tag). *Impact:* M–H.

7. **Mismatches in All routes, drawn apart.** *Today:* left out. *Change:* after the routes, add a muted "Mismatches · another network" section with the same plates, the destination's network badge on the last plate, and the cable where the network changes marked when known. *Why:* locked 7 keeps mismatches apart, and a separate section respects that. A technician fixing a mismatch needs to see it next to the good uplink to compare where they part. *Effort:* S–M. *Impact:* M.

8. **A no-route state that says why and what next.** *Today:* two near-identical lines, no actions. *Change:* one message built from `result.starts` outcomes ("3 ports searched: 2 have no cable, 1 ends at another switch"), plus actions: "Open EDGE-17 in Physical", "Show the jack's path" for a port start, and "Refresh topology" only for an error. *Why:* NetBox separates "No paths found", "Incomplete" and "Path split" with their own wording ([NetBox cable_trace.html](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/templates/dcim/cable_trace.html)). UR §12 asks for one `.empty` pattern with an optional quiet button **[already in the review: the visual pattern]**. *Effort:* S. *Impact:* M.

9. **Name the ports that found nothing.** *Today:* "2 ports · disconnected · no cable" as a count only. *Change:* the line expands to the ports' names, each opening the jack. *Why:* a count tells the technician something is wrong but not where to go. NetBox's related-paths table lists every origin with "Incomplete" when it has no destination ([NetBox cable_trace.html](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/templates/dcim/cable_trace.html)). *Effort:* S. *Impact:* M.

**Medium**

10. **Cable card: the same jack names as the plates, places, and clickable ends.** *Change:* `cableRows` uses `jackName` (needs `numbering`) and adds the rack via `PlacePath`. Each end becomes "Open" on that jack, and a Copy label button is added. *Why:* the same jack must read the same everywhere (the card is opened from a plate that shows the other name). The NetBox SVG labels each device with site, location, rack, face and U ([NetBox `CableTraceSVG` source](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/dcim/svg/cables.py)). *Effort:* S. *Impact:* M.

11. **Cable type, colour and length: needs a data decision (backend).** NetBox cables carry Type, Label, Color and Length ([NetBox, Cables](https://netboxlabs.com/docs/netbox/en/stable/models/dcim/cable/)). Its trace ends with "Total segments" and "Total length", with "+" when a length is unknown ([NetBox cable_trace.html](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/templates/dcim/cable_trace.html)). Sunbird tracks connector type and colour code per port ([Sunbird app brief](https://www.sunbirddcim.com/sites/default/files/AP001_Revised_Sunbird_AppBrief.pdf)). Today `CableDetails` has none of these (`shared/types.ts:60-64`). Adding a medium (copper / fibre) and a jacket colour would let the plate draw the cable as it looks. *Effort:* L (migration, API, UI). *Impact:* M. **Needs the owner** (scope, not a locked decision).

12. **Installed vs proposed route compare (in a plan).** *Today:* proposed plates and cables are dashed (`pathLine.ts:72`, `131`), but there is no "before" route. *Change:* in a plan, add "Compare with installed": the installed route's line above the proposed one, with the changed cables called out ("port 1 moves from AGG-03 to AGG-04"). *Why:* this answers the review question for a plan in one picture. It is drawn from two server traces, so nothing is inferred. *Effort:* L. *Impact:* M–H. Touches the planning flow (D18–D22 family): **needs the owner** to choose where it lives.

13. **Route chip honours the chosen item and counts.** *Change:* the chip shows the chosen mismatch when one was picked on the page (move the mismatch choice into `traceSession`), and "Route 1 of 3:". *Why:* reopening must restore what the user left. D49 says the chip "reopens the Trace page", which implies the same state. *Effort:* S. *Impact:* L–M.

14. **A re-running indicator.** *Change:* a quiet "Updating…" in the page head's meta while `pending` with an old result, kept in a persistent status region. *Why:* DR's keyboard section asks for an always-present status region **[already in the review: the region]**, and this is one more use of it. *Effort:* S. *Impact:* L–M.

15. **Path card wording for a free jack.** *Change:* with a jack selected and `cables === 0`, say "Gi1/0/3 has no cable." and offer "Connect…" in a plan. *Effort:* S. *Impact:* L–M.

16. **One vocabulary for counts.** *Change:* pick one of "equipment" / "places" / "passives". Suggested: path card and Trace page both say "4 cables · 5 equipment · 3 racks". *Why:* the same route read on two screens should give the same numbers in the same words. *Effort:* S. *Impact:* L–M.

**Small**

17. **Pluralise "1 port"** (`TracePage.tsx:691/697/703`; reuse `plural` from `page.ts:36`). S, L.
18. **Walk note words:** start / passes through / end (or "→ AGG" on the last row), not "bridge". S, L.
19. **Walk Open buttons get names:** `aria-label="Open PANEL-A at 3 front"` (the plates already do this, `PathPlates.tsx:261`). S, M for screen-reader users ([Deque, scrollable regions and keyboard, WCAG 2.1.1](https://dequeuniversity.com/rules/axe/4.10/scrollable-region-focusable) is the related keyboard rule; the drawing passes it because its plates are buttons).
20. **Cable buttons named by label:** `aria-label="Cable C-0412 (Network A)"`, falling back to the ID. S, L–M.
21. **Zoom keys:** + / − / 0 (Fit) while the canvas has focus, and the Fit button `aria-pressed` when the zoom is Fit. "Picture only" without the ⛶ glyph, or with a lucide icon plus an aria-label. S, L.
22. **Export buttons:** "Download PNG / Download PDF" **[already in the review: DR §5.2; UR §9 suggests one download menu]**.
23. **Path card targets 32px** **[already in the review: DR §5.4]**.
24. **Lighter frames, 2px cables, amber on shared only** **[already in the review: UR §9; LD for the type tokens of cable IDs]**.
25. **`uplinks.ts:32` uses `facetLabel`** so the ↑ marks and the drawing name a jack the same way. S, L.
26. **Export header adds the installed revision** (`snapshot.revision`) beside the date, so two printouts can be told apart. TIA-606 ties labels to records ([Brady](https://www.bradyid.com/resources/tia-606-c-cable-labeling-standards)); the revision says which record. S, L–M.
27. **Network in words on printed sheets.** LD already notes that the network colours print as one grey, so printed sheets must carry the network name in text **[already in LD]**. Today's header has it (`exportRoute.ts:44`), but each cable in the drawing has colour only. The print sheet (item 3) should print the network name on the cable row. S.
28. **A link to the trace (`trace=<endpoint>`)** **[already in the review: DR address-bar item]**.

### Additions to roadmap B (Trace by uplink and by rack)
B (`docs/roadmap.md:72-74`) plans one drawing per uplink, stacked, headed "Uplink 1 of 2 · Gi1/0/49 → AGG-01", plates both pass marked "on both", and Trace rack as stacked drawings or one combined graph. Added here:
- **Generalise "on both" to "on k of N"** (item 6). A rack trace has many routes, so a binary mark loses the useful middle.
- **For Trace rack, a text matrix before any graph:** rows are the rack's switches, columns are AGG/BB destinations, and each cell holds the port count and the shared passives. NetBox pairs its trace picture with a "Related Paths" table (Origin, Destination, Segments) ([NetBox cable_trace.html](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/templates/dcim/cable_trace.html)). A table scales to a 42U rack where stacked drawings do not, and it exports to CSV directly.
- **Single points of failure first:** the head of a rack trace lists the equipment carrying most of the rack's uplinks, sorted ("HDF-02 carries 14 of 16 uplinks").
- **Uplink headers carry the cable label** of the switch's first cable, which is the one a technician pulls.
- **Export per uplink and per rack** uses the fixed All-routes header (item 1) and the print sheet (item 3).

### Gaps
- No screenshots were taken (Playwright was not allowed), so the visual weight of the items rests on UR's earlier screenshots and on reading the code.
- `trace.css` was searched only for print, focus and reduced-motion rules, not read in full.

## How do comparable tools present a cable/circuit trace, and what is worth borrowing?

### Takeaway
NetBox is the best-documented: a vertical SVG trace with linked nodes and cables, a "Download SVG", a completed/split/incomplete status, total segments and length, and a table of related paths. netTerrain's "Circuit Layout Record" is a one-page, printable view. Sunbird and Device42 document tracing only in marketing terms. Worth borrowing: the status wording, the totals, the related-paths table, and the one-page print sheet.

### Cited Findings
- NetBox follows pass-through ports until a non-pass-through or unconnected end, and "the entire path will be displayed". Cables have Status, Type, Label, Color and Length. — [NetBox, Cables](https://netboxlabs.com/docs/netbox/en/stable/models/dcim/cable/)
- How NetBox's trace SVG is drawn ([NetBox `CableTraceSVG` source](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/dcim/svg/cables.py)):
  - Parent objects at top and bottom, terminations beside them, cables between.
  - Device labels add the manufacturer, type, and the site, location, rack, face and U.
  - A cable shows "Cable {label}" and its status. Its SVG description holds the type and length.
  - The cable stroke is the cable's own colour.
  - Every node and cable is a hyperlink.
  - Fan-in and fan-out are drawn for splits.
- The NetBox trace page ([NetBox cable_trace.html](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/templates/dcim/cable_trace.html)):
  - "Download SVG".
  - Red "Path split" ("Select a node below to continue") and "Asymmetric Path" warnings.
  - Green "Trace Completed" with "Total segments" and "Total length" (m and ft, "+" when not definitive).
  - "No paths found".
  - A "Related Paths" table (Origin, Destination, Segments), current row highlighted, "Incomplete" for no destination.
- pynetbox: `trace()` returns alternating termination lists and cables (None for an incomplete path). Front and rear ports use `paths()` because one port can be on several paths. — [pynetbox dcim docs](https://netboxlabs.com/docs/sdks/pynetbox/dcim/)
- netTerrain's Circuit Layout Record is "a one-page view" of one end-to-end path, in block or swimlane form. The block layout shows the map-level path on top and each node's hierarchy as text below. It can be launched from any point on the circuit and is generated from the connection data. — [Graphical Networks, CLR](https://graphicalnetworks.com/?p=18415); [Graphical Networks blog](https://graphicalnetworks.com/blog-circuits-in-fiber-plant-documentation-osp-circuit-layout-records/)
- Sunbird dcTrack: scanning a patch cord "brings up the entire circuit trace". It tracks port usage, connector type and colour code from NIC through panel to uplink. — [Sunbird features](https://sunbirddcim.com/data-sheets/dctrack-features-benefits); [Sunbird app brief](https://www.sunbirddcim.com/sites/default/files/AP001_Revised_Sunbird_AppBrief.pdf)
- Device42: hovering over a patch-panel port shows its full connection path, and cables can be traced from the rack view. — [Device42 cables docs](https://docs.device42.com/infrastructure-management/connectivity/cables/)

### Inferences
- Net-Top already matches NetBox on following pass-through ports and on linking plates and cables. It lacks NetBox's explicit trace status words, totals and an origin/destination table that scales. Those are items 8, 9 and B's matrix.
- The netTerrain CLR's "picture on top, hierarchy as text below" is exactly the Trace page's drawing plus walk. What it adds is that the result is one printable page (item 3).
- Scan-to-trace (Sunbird) suggests a later idea: a QR code with the cable label on printed labels that opens `trace=<endpoint>`. This depends on the URL item in DR.

### Gaps
- I found no primary documentation for Nautobot's trace UI (it is a NetBox fork and probably similar, unverified), PatchManager, Fluke LinkWare (a test-report tool, not tracing) or OpManager trace presentation. The searches returned marketing pages or other vendors.
- I found no public screenshots or docs of dcTrack's circuit trace layout.

## What makes a path diagram readable and printable for field technicians?

### Takeaway
Technicians match what is printed on the hardware: the cable label at both ends, the panel and port identifier, the rack and U. A field sheet should therefore lead with labels (not internal IDs), give each end's place, carry the network as text (colour does not survive grey print), state the direction (from start to AGG/BB), and fit a real page.

### Cited Findings
- TIA-606 (B criteria as summarised): labels are legible, permanent, and "placed at both ends of cables". TIA-606-C "requires you to link a record for each identifier that is printed on a label". — [Brady, TIA-606-C](https://www.bradyid.com/resources/tia-606-c-cable-labeling-standards)
- In the TIA-606-B scheme, a patch-panel port identifier is space, rack, panel position and port (fs.xy-r:P). A 48-port panel is numbered 01–48. (Secondary source; whether -C keeps the exact pattern is unconfirmed.) — [Panduit slides via search summary](https://www.slideshare.net/slideshow/dc-labeling-convention/56834985)
- The NetBox trace labels each device with its location down to rack, face and U. — [NetBox `CableTraceSVG` source](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/dcim/svg/cables.py)
- Network colours print as one grey, so printed sheets must carry the network name in text. — `docs/history/look-details-research-2026-11-26.md` (line 235)

### Inferences
- Use the cable label first in the walk, the cable card and the print sheet (items 2, 10). Show the U number of each plate in the walk's Where column. The plates already know the rack. Check whether `index.places` carries the unit; `sheet.ts` `RowItem.unit` does.
- A/B ends: the cable card names A and B. The walk shows "arrives at / leaves from", which is direction-relative. The print sheet could add the cable's A/B per row so the sheet matches labels printed per end.

### Gaps
- No primary TIA-606-C text, and no field-technician UX study specific to trace sheets, was found. The guidance rests on standard summaries and vendor practice.

## Export: quality, accessibility and text alternatives

### Takeaway
Today's export is a light-theme raster (ratio 2, max side 8000 px) with an ASCII-only invisible header. That suits a picture for chat, but it is weak as a document: there is no searchable walk, no alt text, Hebrew is lost, the page size is arbitrary, and the All routes header is wrong. Text alternatives (copy, CSV, a text PDF) and a page-sized print sheet close the gap.

### Cited Findings
- Code facts: `map/exportRoute.ts:4-14` (EXPORT constants), `51-57` (ASCII text layer), `59-68` (file name), `141-160` (canvas header), `187-201` (light theme, `skipFonts`), `229-251` (PDF one page, image plus invisible text).
- PDF images should have alt text (PDF1). Images of text are a last resort, and the text alternative should contain the same text. Scanned or image-only PDFs lack real text (PDF7). — [W3C PDF1](https://www.w3.org/WAI/WCAG22/Techniques/pdf/PDF1); [W3C Understanding 1.4.9](https://www.w3.org/WAI/WCAG21/Understanding/images-of-text-no-exception.html); [W3C PDF7](https://www.w3.org/TR/2014/NOTE-WCAG20-TECHS-20140311/PDF7)
- `@page { size: A4 landscape }` and named sizes are Baseline 2024. — [MDN, @page size](https://developer.mozilla.org/en-US/docs/Web/CSS/@page/size)
- NetBox offers "Download SVG" of its trace (vector, text stays text). — [NetBox cable_trace.html](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/templates/dcim/cable_trace.html)

### Inferences
- An SVG export of our drawing would need a renderer of its own (the plates are HTML). Lower cost: keep PNG for pictures, and make the PDF a text document (walk as text plus the picture with alt text = the Copy-as-text form).
- A jsPDF alt-text or tagged-PDF path is uncertain (gap). Browser print of a dedicated print sheet gives a text PDF with Unicode and RTL for free. That favours item 3 over improving jsPDF.

### Gaps
- Whether jsPDF can produce tagged PDFs with /Alt on images was not checked.

## Small things: wording, counts, empty, no-route and error states, keyboard

### Takeaway
Mostly S-sized fixes: pluralisation, the "bridge" token, generic "Open" buttons, cable buttons named by ID, three vocabularies for counts, a path-card empty line that ignores the selected free jack, no re-running indicator, and no zoom keys. See items 13–25 above with file:line.

### Cited Findings
- Evidence is listed in the first section (`TracePage.tsx:691-703`, `792`, `794-802`; `PathPlates.tsx:94`; `PathBar.tsx:82-115`; `trace/page.ts:47-59`; `paths/sheet.ts:77-88`; `TraceCanvas.tsx:129-166`).
- Scrollable regions must be reachable by keyboard (WCAG 2.1.1). Our canvas passes because its plates are buttons. — [Deque axe rule](https://dequeuniversity.com/rules/axe/4.10/scrollable-region-focusable)

### Inferences
- Error state: "Refresh topology" is offered for any trace error (`TracePage.tsx:203-213`). It fits a stale-topology error, not a server or network failure, so a "Try again" for the trace itself should sit beside it.

### Gaps
- No user-testing evidence on which wording ("places" or "equipment") technicians prefer. That is the owner's choice.

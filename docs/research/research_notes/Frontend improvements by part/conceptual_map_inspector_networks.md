# Conceptual map (the network tree), the inspector card and the Manage networks tab: improvements

Scope: `frontend/src/features/map/` (the tree, the Node tab), `features/inspector/`, `features/networks/`. Read-only research, 2026-12-06, branch `networks-c1`. Code evidence is `file:line` in `frontend/src/features/`. "Already in the review" means it was proposed in `docs/history/design-review-2026-11-25.md` (DR), `ui-research-2026-11-25.md` (UR) or `look-details-research-2026-11-26.md` (LD) and is **still open in the code**, unless the note says otherwise. Anything C1 already covers (`docs/plans/2026-12-02-networks.md`: stored colours, picker, warnings, Remove…, the meta line and foot hint, readable jack numbers, fallback) is left out. "Needs the owner (Dnn)" marks ideas that would reopen a locked decision.

## Objective: the improvement list, big to small

### Takeaway
The tree's logic is sound (cables only, roles only, lit and dimmed selection, cut off). The biggest gaps are about **scale and access**. Every line is a keyboard tab stop with an ID label. The fit button ignores the fit rules. Nothing changes as you zoom out, so the text gets too small to read. There is no text or outline version of the tree. Problems can only be filtered, not stepped through or counted by kind. Then come the Node tab's dead "+N more" lines and cable rows you cannot click, inconsistent mark wording, and some small items on the inspector and networks.

### Cited Findings
(Each item gives: what it is today, what to change, why, effort, impact.)

**A. Big (layout, scale, accessibility)**

1. **Every tree line is a Tab stop announced by IDs. Fix it now.**
   - *Today:* nodes are made non-focusable (`map/hierarchyFlow.ts:203-208`, `fixed = {…, focusable: false}` spread into frames, tops and cards at :238, :256, :269, :300). Edges get no `focusable` (`hierarchyFlow.ts:359-375`), and `<ReactFlow>` does not set `edgesFocusable` (`map/HierarchyCanvas.tsx:496-520`).
   - *Library behaviour:* in the installed @xyflow/react 12.12.0, `isFocusable = !!(edge.focusable || (edgesFocusable && typeof edge.focusable === 'undefined'))`, the store default is `edgesFocusable: true`, and a focusable edge gets `tabIndex 0`, `role="group"` and the label ``Edge from ${edge.source} to ${edge.target}`` (grep of `node_modules/@xyflow/react/dist/esm/index.js`).
   - *Effect:* a keyboard user tabs through every line (58+ on the campus Network A) and hears internal IDs like "line:…". The library documents nodes and edges as "keyboard-focusable and operable" by default ([React Flow, Accessibility](https://reactflow.dev/learn/advanced-use/accessibility)).
   - *Change:* `edgesFocusable={false}` on the canvas, or `focusable: false` per edge. Lines are drawing aids and never selectable (CLAUDE.md: "Map lines are drawing aids").
   - *Effort / impact:* S, high for keyboard and screen-reader users.

2. **An outline twin of the tree (a text view).**
   - *Today:* the only way through the tree is its canvas. The cards are buttons, but Tab order follows the projection's node array, not the tree. There is no `tree` role, no levels and no arrow keys.
   - *Practice:* the APG tree view pattern gives `tree` / `treeitem` / `group`, `aria-expanded` on parents, arrow keys (Right/Left open, close and move to child or parent; Up/Down; Home/End), type-ahead "especially [for] more than 7 root nodes", `*` to expand siblings, and `aria-orientation="horizontal"` for horizontal trees ([WAI-ARIA APG, Tree View](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/)). W3C says complex diagrams need a long description, ideally structured text, shown "as part of the main content" or linked beside the image ([W3C WAI, Complex images](https://www.w3.org/WAI/tutorials/images/complex/)).
   - *Change:* a "Tree | List" switch in the tree's panel. The list shows BB › frame (AGG pair) › node › switch, with the same marks and counts, as an APG tree. Choosing an item calls the same `session.select`, so the Node tab, the lighting and the pan stay as they are. It reuses `buildHierarchies` and `hierarchyLayout` order, so no new domain work is needed. It also helps on paper and in tickets (copy the list).
   - *Effort / impact:* M, high (accessibility, and fast scanning at campus size). Does not reopen D40 (the tree stays the one view; the list is a reading of it).

3. **Make the zoom and fit button follow the tree's own fit rules.**
   - *Today:* the automatic fit fits the width at zoom 0.6–1 and starts at the top (`map/hierarchyFit.ts:9`, `HIERARCHY_FIT = {…FIT, minZoom: 0.6, fit: 'width'}`). It accounts for the panel and the dock (`besidePanel`, `HierarchyCanvas.tsx:157-167`; `fitVisible` :354-395). But the stock `<Controls showInteractive={false} />` (:527) uses React Flow's own fit-view, which fits the whole tree and allows `minZoom={0.1}` (:517).
   - *Size at campus scale:* by `hierarchyLayout.ts:7-28`, 58 closed cards × (22+4) px plus 16 frame gaps of 12 px plus the 44 px head is about 1,750 px tall and 784 px wide. Fitting that into about 800 px of height gives zoom ≈0.45, so 13 px text is drawn at ≈6 px.
   - *Change:* pass Controls' fit callback (`onFitView`) to the same `fitVisible()`. Optionally offer two fits: "Fit width" (today's automatic) and "Whole tree". Raise `minZoom` to about 0.3.
   - *Effort / impact:* S, medium. Verify the Controls prop name against 12.12 (see Gaps).

4. **Semantic zoom: below a readable zoom, cards change form instead of shrinking.**
   - *Today:* one card form at every zoom (`HierarchyNodeCard.tsx`, `FrameCard.tsx`, `TierCard.tsx`). minZoom is 0.1 and maxZoom 1.6 (`HierarchyCanvas.tsx:517-518`).
   - *Research:* in semantic-zoom work, each level labels its nodes "without overlaps", and what is visible stays visible as you zoom in ([De Luca et al., multi-level tree / semantic zoom](https://arxiv.org/pdf/1906.05996)). Overlapping labels are "a major hit to readability" ([Gray et al. 2023, readable tree layouts](https://ar5iv.arxiv.org/html/2305.09925)). Readability "at any given zoom level" should keep "something readable" ([Top-Down Drawings of Compound Graphs](https://arxiv.org/pdf/2312.07319)).
   - *Change:* read the zoom with `useStore(s => s.transform[2])`. Below about 0.7, put a class on the surface that hides `.hcard-end` badges and the open lists, enlarges the names (counter-scaled) and shows marks as one ⚠ dot. Below about 0.4, show frames and BBs only, with "N nodes" on each frame.
   - *Effort / impact:* M, high at campus size. Respects D40 (laid out from data, nothing saved).

5. **Step through problems, and count them by kind (Meraki-style status filter).** *Partly already in the review* (DR §3.4 "Problems: 7 · ‹ Prev / Next ›"; still not built: `HierarchyPanel.tsx:73-81` has only the checkbox).
   - *New here:* Meraki's topology fades everything that does not match a chosen status card ("selecting the 'Offline' card highlights the offline device and fades the rest"), per Meraki's Enhanced Topology docs as quoted in a search summary; the page now 404s ([Meraki Enhanced Topology](https://documentation.meraki.com/MS/Monitoring_and_Reporting/Enhanced_Topology)). Auvik shows alerts "directly on top of an affected device" ([Auvik, network navigation](https://www.auvik.com/features/network-navigation/), vendor page).
   - *Change:* in the panel, one count per mark: "No uplink 3 · Chained only 2 · Only another network 1 · AGG with no BB 1". Each count is a toggle that keeps only that kind. Today Only problems keeps all kinds (`hierarchyLayout.ts:89-98`). Add ‹ › to step through the kept cards in layout order (selection pans, never refits, D40). The per-kind counts already exist (`hierarchy.ts:577-586` counts `chained` etc. per card).
   - *Effort / impact:* S–M, high for the owner's "what is wrong" question.

6. **Dimming kills contrast.** *Already in the review* (DR §3.1; UR §7). Still `opacity: 0.35` in `map/map.css:388-393`, and lines at 0.25 in `HierarchyCanvas.tsx:100`.
   - *Change:* dim borders, fills and lines only, keep the text at `--text-muted`, as the review proposed.
   - *Effort / impact:* S, high.

7. **The floating panel covers the canvas and forces the `besidePanel` workaround.** *Already in the review* (UR §7 "a column strip at the top"). Still a `<Panel position="top-left">` (`HierarchyPanel.tsx:68`), and the fit works around it (`HierarchyCanvas.tsx:156-167`). Effort M, impact medium.

8. **Click targets shrink below WCAG 2.5.8 once zoomed out, and open-card switch rows are 20 px when stacked.**
   - *Today:* closed card 22 px (`hierarchyLayout.ts:12`), switch rows 20 px stacked with no gap (`hierarchyLayout.ts:24`, `OPEN_ROW = 20`).
   - *Practice:* WCAG 2.2 SC 2.5.8 asks for targets of at least 24×24 CSS px, or spacing so that 24 px circles do not overlap ([W3C, Understanding 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)). Closed cards pass at zoom 1 through the 4 px gap. Adjacent 20 px switch rows fail. At the automatic minimum zoom of 0.6, every card is about 13 px.
   - *Change:* `OPEN_ROW` 24. Semantic zoom (item 4) covers the zoomed-out case.
   - *Effort / impact:* S, medium.

**B. Selection, the Node tab and dependencies**

9. **"+N more" is dead text.**
   - *Today:* "Depends on it" stops at 40 and "Cables" at 30, then prints `+N more` as a plain `div` (`map/HierarchyDrawer.tsx:473-474, 579-596, 604-619`). An AGG on the campus has 26 dependents (status.md campus timings), and a BB has more, so the cap is reached.
   - *Change:* a "Show all N" button. Alternatively, "List in Inventory" (the Inventory already has the rows and the network pill, D37/D38).
   - *Effort / impact:* S, medium.

10. **Group "Depends on it" by node, cut off first.**
    - *Today:* a flat list of names, each with "cut off" or "another way up" (`HierarchyDrawer.tsx:563-597`).
    - *Practice:* dependency tools group downstream devices under their parent so that one failure reads as one line, e.g. LibreNMS's parent/child "Router 1 is down which is affecting 3 child devices" ([LibreNMS community](https://community.librenms.org/t/device-dependencies-router-1-is-down-which-is-affecting-3-child-devices/8467)).
    - *Change:* group the rows under "Node B-12 · 9 switches · 2 cut off" headings, folded when there are more than 5 groups. Each heading selects that card.
    - *Effort / impact:* M, medium.

11. **The Node tab's cable rows are not clickable.**
    - *Today:* `HierarchyDrawer.tsx:604-616` renders the port and the far equipment as text. The cable card (D52, `paths/CableCard` with the `cableActions` context) exists and opens "Go to cable".
    - *Change:* make each row a button that opens the cable card, and the far name select that device.
    - *Effort / impact:* S, medium.

12. **Say the selection out loud.**
    - *Today:* selecting lights and dims the tree visually. Nothing is announced (no `aria-live` in `features/map/*.tsx`; the grep found none). React Flow's own a11y layer uses an `aria-live` region for moves ([React Flow, Accessibility](https://reactflow.dev/learn/advanced-use/accessibility)).
    - *Change:* one polite live region: "EDGE-17 selected: 2 uplinks, 3 depend on it, 1 would be cut off." Built from the same `Lit` counts.
    - *Effort / impact:* S, medium for screen readers.

13. **Hover preview of the way up (optional).**
    - *Practice:* Meraki opens device and link pop-overs on hover ([Meraki, Network Topology](https://documentation.meraki.com/Switching/MS_-_Switches/Operate_and_Maintain/Monitoring_and_Reporting/Network_Topology)).
    - *Change:* a transient outline of the hovered card's way up only, with no dimming and no dock change. Tooltips only repeat what is on screen (LD §5.8).
    - *Effort / impact:* M, low–medium. It adds a second "light" state, so decide with the owner whether it muddies D40's one selection.

**C. Legibility, wording and the key**

14. **Explain the bare numbers on the card.** *Already in the review* (DR §3.3). Still title-only: `HierarchyNodeCard.tsx:20-36` (fault count's meaning in `title`; bare switch count `hcard-n`), site name only as `title` (:95, :139). Effort S, impact high (screenshots and touch lose titles).

15. **One wording for the marks everywhere.**
    - *Today:* the card rows say "chained", "no uplink" and "other network" (`map/hierarchyDetails.ts:12-16`, `MARK_TEXT`, used at `HierarchyNodeCard.tsx:125` and `HierarchyDrawer.tsx:187`). The Node tab's sentence says "Chained only", "No uplink" and "Only another network" (`HierarchyDrawer.tsx:361-374`), and ui-spec §3 says "chained only, only another network".
    - *Change:* use "chained only", "no uplink", "only another network" in `MARK_TEXT`, so Inventory's Problems, the card, the tab and the spec say the same.
    - *Effort / impact:* S, medium (truthful, ui-spec §1).

16. **The key lists only part of the marks.**
    - *Today:* the key (`HierarchyPanel.tsx:90-112`) explains lines, the peer link, proposed, "no BB" and "2↑ 1". It does not explain ⚠ N, "no uplink", "chained only", "only another network", "cut off", teal (selection or route) or the dimmed state.
    - *Change:* add those rows. ui-spec §1 says "a colour never replaces a label", so teal and dimmed need a written meaning.
    - *Effort / impact:* S, medium.

17. **"Only nodes with problems" also keeps AGG frames with no BB.**
    - *Today:* `hierarchyLayout.ts:94-98` keeps a frame when an AGG has no BB, but the label reads "Only nodes with problems" (`HierarchyPanel.tsx:79`).
    - *Change:* "Only problems". The CLAUDE.md feature list already calls it that.
    - *Effort / impact:* S, low.

18. **Italic 11-ish text.** *Partly fixed:* the column heads now use `--t-xs` (`map/map.css:163-168`). Still italic: `.hcard-rest` (`map.css:410-418`, `font-style: italic`), as DR §3.5 noted. Drop the italic. Effort S, impact low.

19. **Show the network's colour in the panel heading.**
    - *Today:* the panel's `h2` is the bare name (`HierarchyPanel.tsx:69-71`), while the Node tab heading has a dot (`HierarchyDrawer.tsx:215`) and the inspector has a `NetworkBadge`.
    - *Change:* use `NetworkBadge` (name and dot) in the panel. This matters more now that C1 lets colours be chosen.
    - *Effort / impact:* S, low.

20. **Dead edge styling (cleanup).**
    - *Today:* `hierarchyFlow.ts:369-373` sets `style.stroke` to the network colour and `strokeWidth` 2/4. `HierarchyLine` (`HierarchyCanvas.tsx:72-106`) ignores `props.style` and draws `--border-strong` 1.5/3.
    - *Change:* delete the unused style, or decide deliberately whether lines carry the network colour. UR §7 cites Grafana's node graph keeping lines neutral, so delete.
    - *Effort / impact:* S, none visible (maintainability).

21. **Long columns: use the width.**
    - *Today:* node cards are one column at x = 490, and the whole tree is 784 px wide (`hierarchyLayout.ts:7-10, 163`), while the page beside the dock is about 1,100 px at 1536 px. A frame with many cards is a tall stack, and BB lines run a long way down to frames.
    - *Change:* when a frame has more than about 8 closed cards, flow them into two columns under the frame. The layout stays computed, pure and unsaved (D40). This halves the scroll on the campus.
    - *Research:* crossings (not bends) matter most for reading, and the crossings that matter are those on the path being followed ([Purchase 1997](https://link.springer.com/doi/10.1007/3-540-63938-1_67); Ware et al. via [Huang et al., eye-tracking study](https://arxiv.org/pdf/0810.4431)). A two-column wrap adds no crossings, because the lines stay frame → own cards.
    - *Effort / impact:* M, medium.

**D. Inspector card (`features/inspector/`)**

22. **The inspector builds every hierarchy a second time.**
    - *Today:* `Inspector.tsx:103`: `useMemo(() => buildHierarchies(index), [index])`, per mount and per index, without the installed sets. The map builds its own (`HierarchyCanvas.tsx:231-234`). CLAUDE.md asks for snapshot-only work "once per snapshot".
    - *Change:* App passes one `hierarchies`. That is about 25 ms per build on the campus (status.md), and it also keeps the Way up line consistent with the tree in a plan.
    - *Effort / impact:* S, low–medium.

23. **Way up names are plain text.**
    - *Today:* `inspector/model.ts:76-83` returns `{name}` pieces rendered by `Pieces` (`Inspector.tsx:209-214`).
    - *Change:* make each name a link that opens that device in the inspector, and keep Show on map for the tree. The Node tab's Way up chips already do this (`HierarchyDrawer.tsx:551-557`).
    - *Effort / impact:* S, medium.

24. **Way up hides the mark.**
    - *Today:* a chained or other-network switch shows "1 uplink: EDGE-05, AGG-03". The mark only appears when there is no circuit at all (`model.ts:64-75`).
    - *Change:* append the mark chip ("chained only", "only another network") from the same `UplinkMark`, so the card agrees with the tree and Inventory's Problems.
    - *Effort / impact:* S, medium.

25. **Depends on it: N (M cut off) on the card.** A single line drawn from `dependents(...)`. It answers the owner's second question from every view, not only the tree. **Needs the owner (D49)**, because it changes the short card's contents. Effort S, impact medium.

26. **Status and IP on the card.** *Already in the review* (DR §6.5, touches D49).

**E. Manage networks tab (`features/networks/`; outside C1's plan)**

27. **A header row (Colour · Name · Switches).** *Already in the review* (DR §10.1). C1's rows (swatch, name, count, pencil, Remove…) do not add one. Effort S.

28. **The count opens Inventory filtered.** *Already in the review* (DR §10.2).

29. **Count the same thing the refusal counts.**
    - *Today:* the row says "N device(s)" (`NetworksDrawer.tsx:~209`, the `activeDeviceCounts` "any role but passive", `networks/model.ts:8-15`). C1's removal refusal says "12 switches" (plan Task 2).
    - *Change:* label the count "switches" (or count switches only) so the row and the refusal use one unit.
    - *Effort / impact:* S, medium (truthful).

30. **Show this network on the tree.** A row action that sets the header network and opens Conceptual (the same `showNetwork`). Optionally, each row gets the tree's summary line (`summaryText`, `HierarchyPanel.tsx:9-18`: "1 BB · 3 AGG · 12 nodes · 40 switches") and its problem count. Effort S–M, impact medium.

31. **A find box above about 12 networks.** C1's 12 defaults imply a dozen or more networks is expected. Effort S, impact low.

### Inferences
- Do items 1, 3, 6, 14, 15 and 16 first: all S, and they fix correctness (keyboard, contrast, truthful words) without design changes. Items 2, 4 and 5 are the real scale and access upgrades and deserve a demo (D30).
- Items 9–11 and 23 make the Node tab and the inspector "navigable": every name and count leads somewhere. The tools surveyed (Meraki pop-overs, Auvik click-to-detail) all treat map elements as entry points.

### Gaps
- Not run: no screenshot or axe run (servers and Playwright were out of scope). Items 1 and 3 are from reading the code and the library source, not observed in a browser.
- I did not verify the exact `Controls` prop for a custom fit (`onFitView`) in 12.12. Check `node_modules/@xyflow/react/dist/esm/additional-components/Controls` before building item 3.
- Whether focusing a button inside a non-focusable node that is off-screen scrolls React Flow's pane (a known class of issue) is untested. It matters for Tab through cards and for item 2.

## How do comparable network tools present hierarchy, selection, dependencies and problems?

### Takeaway
Shared patterns: problems shown on the device and filterable by status with the rest faded (Meraki, Auvik); hover or click pop-overs for detail (Meraki); groups that collapse to one symbol (Juniper NorthStar); dependency views built from parent/child links (LibreNMS). Net-Top's tree already does the fade-on-select and the dependents. The ideas worth borrowing are **status filters with counts**, **one-click from a map element to its detail**, and **collapsing groups**.

### Cited Findings
- **Meraki:** the Layer 3 view "is structured as a tree", with each device's upstream position set by the default route. Hovering a link shows negotiated speed and usage; hovering a node lists subnets and routes. Three or more nodes on one subnet are drawn as one pipe icon. The page may fail to load past 400 switches or 1,000 nodes per network ([Meraki, Network Topology](https://documentation.meraki.com/Switching/MS_-_Switches/Operate_and_Maintain/Monitoring_and_Reporting/Network_Topology)).
- **Meraki Enhanced Topology:** clicking a status card filters the map, e.g. "Offline" highlights the offline device and fades the rest. Third-party devices have grey striped borders. This is from a search summary; the doc URL now returns 404 ([Meraki Enhanced Topology](https://documentation.meraki.com/MS/Monitoring_and_Reporting/Enhanced_Topology)).
- **Auvik:** alerts appear "directly on top of an affected device" so you can also see what it connects to, and a click opens the alert detail. One-click drill-down expands condensed sections (vendor marketing pages via search: [Auvik network navigation](https://www.auvik.com/features/network-navigation/), [Auvik mapping](https://auvik.com/network-management-software/network-mapping-software)).
- **netbox-topology-views:** built from NetBox cables. It filters by name, site, tag and device role. Positions come from a physics engine, with saved coordinate groups for different arrangements. `draw_default_layout` defaults to False, so it does not draw until filtered ([netbox-topology-views on GitHub](https://github.com/netbox-community/netbox-topology-views); [PyPI 3.0.0](https://pypi.org/project/netbox-topology-views/3.0.0)).
- **LibreNMS:** the Dependency Map is drawn from configured parent/child dependencies ([LibreNMS docs, Dependency Map](https://docs.librenms.org/Extensions/Dependency-Map)). A user with about 320 devices complained that every device is drawn even without dependencies, giving a crowded cloud ([LibreNMS community](https://community.librenms.org/t/customising-the-device-dependency-map/15753)). Large dependency sets made the map "very slow … not useful anyway" ([LibreNMS community, performance](https://community.librenms.org/t/device-dependencies-performance-issues/20699)).
- **Juniper NorthStar:** collapsing a group shows it as a single icon on the map, with only its name in the left pane ([Juniper NorthStar, groups](https://juniper.net/documentation/en_US/junos-space-apps/connectivity-services-director5.3/topics/task/configuration/northstar-topology-map-group-pop-up-csd.html)).
- **Cisco Catalyst Center:** I found no public doc on tiers, collapse or focus. Cisco Cloud Control's topology has "focus on visible sites" and search ([Cisco Cloud Control Topology](https://www.cisco.com/c/en/us/td/docs/ai/cisco-cloud-control/articles/cisco-cloud-control-topology.html)).

### Inferences
- Net-Top is ahead in one respect: dependents and "cut off" come from real cables and passives, not hand-entered parents (contrast LibreNMS). Keep that as the selling point. Borrow the presentation (status counts, grouping), not the data model.
- LibreNMS's "crowded cloud" and slow map are the failure the tree avoids by drawing one network, laid out from data (D40, D41). Do not reintroduce several networks (D41, needs the owner).
- Meraki's pipe icon for 3+ nodes on a subnet and NorthStar's collapse are the same idea as item 4 (semantic zoom): fold a frame's cards into "N nodes" when zoomed out.

### Gaps
- No primary docs found for SolarWinds NTM, Netdisco, Nautobot or Observium map behaviour within the call budget. Auvik findings are from vendor marketing, not product docs.

## What does research say about tree and graph readability at scale, and how does this map compare?

### Takeaway
Crossings matter most, especially on the path a reader follows. Labels must not overlap and must stay readable at every zoom. The tree's layered, left-to-right layout with lines only from a frame to its own cards has almost no crossings, which is good. Its weak points are **readability when zoomed out** (one card form) and **height** (one long column).

### Cited Findings
- Of five aesthetics, reducing edge crossings "is by far the most important"; bends and symmetry matter less ([Purchase 1997, Springer](https://link.springer.com/doi/10.1007/3-540-63938-1_67)).
- What matters is the crossings on the path being followed, not the total (Ware et al., cited in [Huang, Eades & Hong, eye-tracking study](https://arxiv.org/pdf/0810.4431)). Körner et al. found crossings the strongest influence on response time for hierarchical graphs (same source).
- Larger crossing angles make graphs easier to read ([JVLC 2014 via Unpaywall](https://unpaywall.org/10.1016%2Fj.jvlc.2014.03.001)).
- Semantic zoom criteria: each level labels its nodes without overlap, and a node shown at one level never disappears when you zoom further in ([De Luca et al.](https://arxiv.org/pdf/1906.05996)). Overlapping labels are a standard readability failure metric ([Gray et al. 2023](https://ar5iv.arxiv.org/html/2305.09925)). Readability should be spread "uniformly across z" so something is always legible ([Top-Down Drawings of Compound Graphs](https://arxiv.org/pdf/2312.07319)).
- Most people cannot read networks drawn with super-nodes or edge bundling, per a visualization literacy study cited in [De Luca et al.](https://arxiv.org/pdf/1906.05996).

### Inferences
- The tree's square right-angle lines (`borderRadius: 0`, `HierarchyCanvas.tsx:74-78`) meet cards at 90°, which is fine. UR §7's rounded corners are cosmetic.
- Crossings arise only from BB → frame lines when a frame hangs off two BBs. Sorting frames by the BB set they reach (all "BB-01 only" frames together, then "both") would cut them. Verify on the campus fixture before building (Gaps).
- Do not bundle edges or use super-nodes (literacy finding). A folded frame should say "N nodes" in words, not as an abstract blob.

### Gaps
- I did not measure the actual crossing count on the campus fixture. Whether frames are already ordered by their BB set is not visible from `hierarchyLayout.ts` (it follows `h.groups` order, built in `hierarchy.ts`).
- No controlled study found on label legibility thresholds under zoom (pixel size versus task success).

## How should a graph or canvas UI handle accessibility (keyboard, screen readers, a list twin)?

### Takeaway
Give the drawing a structured text twin (an APG tree), keep only meaningful things focusable, announce selection changes, and meet target size. Today the tree fails the second point (every line is focusable) and has neither a twin nor announcements.

### Cited Findings
- React Flow: nodes and edges are keyboard-focusable by default. Tab moves focus, Enter/Space selects, Escape clears, arrows move selected nodes. `ariaLabelConfig` localises built-in strings. A node's default role is `group`, and `ariaRole: 'button'` is discouraged when a node has interactive children. `autoPanOnNodeFocus` pans to a focused node. An `aria-live="assertive"` region announces moves ([React Flow, Accessibility](https://reactflow.dev/learn/advanced-use/accessibility)). The installed 12.12.0 labels a focusable edge ``Edge from ${source} to ${target}`` (library source).
- APG tree view: roles `tree`/`treeitem`/`group`; `aria-expanded` only on parents; arrows, Home/End, type-ahead, `*`; `aria-level`/`aria-setsize`/`aria-posinset` when not every item is in the DOM; `aria-activedescendant` as an alternative to moving focus ([WAI-ARIA APG, Tree View](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/)).
- Complex images need a short and a long description. A structured long description (headings, lists, tables) is best shown in the main content or linked beside the image, or grouped with it in a `<figure role="group">` ([W3C WAI, Complex images](https://www.w3.org/WAI/tutorials/images/complex/)).
- Target size of at least 24×24 CSS px, or the spacing exception ([WCAG 2.2, 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)).

### Inferences
- Since nodes are non-focusable and the inner cards are `<button>`s, Tab reaches cards in projection order (tops, frames, cards). With item 1 fixed this is usable but flat. The APG twin (item 2) gives structure, levels and arrows.
- Use `ariaLabelConfig` to make the Controls' labels plain English matching the app's words ("Zoom in", "Fit the tree").
- Shortcuts sheet, skip link and focus-to-dock-heading are already in DR §12. Not repeated.

### Gaps
- No screen-reader test was run (NVDA/VoiceOver). Behaviour inside React Flow's transformed viewport is unverified.

## Small things: card wording, counts, colour, empty states, the inspector's lines

### Takeaway
Mostly consistency fixes: one wording for marks, one unit for counts, written meanings for colours, actionable "+N more", and the network colour wherever the network is named.

### Cited Findings
- Tooltips must not hold information vital to the task and must open on keyboard focus ([NN/g, Tooltip guidelines](https://www.nngroup.com/articles/tooltip-guidelines/), as cited in DR §3.3). Content on hover must be dismissable and hoverable ([W3C, 1.4.13](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html), as cited in LD §5.8).
- Text contrast of 4.5:1 for anything still clickable ([W3C, non-text contrast / 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), as cited in DR §3.1).

### Inferences (code evidence, no external source needed)
- Empty states on the tree: "No networks yet. Create one with Manage networks." / "<Name> has no switches yet." (`HierarchyCanvas.tsx:473-480`). Good wording, but "Manage networks" is not a button there. Make it one (S). With Only problems and nothing left: "No problems here" (`HierarchyPanel.tsx:81`). Add "Show all" next to it (S).
- `summaryText` drops "0 BB" but keeps "0 AGG" (`HierarchyPanel.tsx:9-18`). Either drop zeros consistently or keep both (S, low).
- The open-card "▴" close glyph has `title="Close"` only (`HierarchyNodeCard.tsx:98`). The button's accessible name is the node name plus "▴". Give it `aria-label="Close <node>"` (S).
- `FrameCard` peer link is a `span` with only `title="Peer link"` (`FrameCard.tsx:37`). Add visually hidden text so "AGG-03 peer AGG-08" reads (S).
- The Node tab's "Depends on it · N" and "Cables (N)" use two count styles in one panel (`HierarchyDrawer.tsx:563, 602`). Pick one (S).

### Gaps
- I did not check how the Inspector looks with no equipment selected (that shell is in App, not `features/inspector/`), or the C1 demo's exact Manage networks row markup (the HTML demo was not opened).

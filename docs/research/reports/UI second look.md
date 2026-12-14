# UI second look

Date: 2026-12-14. For M5d part 4c (D65), step B of [the research design](../../superpowers/specs/2026-12-14-m5d-4c-ui-research-design.md). Proposals only: no product code changed.

**What was read.** All 93 screen states of `frontend/e2e-shots/4c/` at light 1536×864, plus dark, 1280×720 and the Hebrew-shaped (`he`) pictures where they differ. The approved demo ([direction C](../../history/demos/look-directions-demo.html)), `docs/ui-spec.md`, `frontend/src/shared/theme.css`, and D33, D40, D41, D43, D52, D55, D57, D61, D64, D65.

**How to read the citations.** A picture shown here is a copy in [`ui-second-look/`](ui-second-look/). A linked name opens the copy. A name in `code` with no link is a file in `frontend/e2e-shots/4c/` (untracked); a name cut with "…" means that state's pictures in every theme and size. Sizes in px were measured on the 1536 pictures. Colours were sampled from the pictures and match `theme.css`. Contrast numbers are WCAG 2 ratios I computed from the hex values.

**Limits.** The pictures use the acceptance data (14 devices) and one Hebrew-shaped node. No picture shows a campus-size tree or a 500-row list, so the tree and the lists are judged on small data. Two states are missing from the set: patching in Range mode with its pairs, and Explore with no match.

---

## 1. The whole app in one page, worst first

The app is correct and consistent. It is plain and tiring for six reasons. They are in order of how much they hurt.

**1. The work is small and the screen is empty.** On the patching page the two faceplates cover 9% of the work area (two faces of 382×108 px in 1264×728 px). The tree is three cards in a 1488×790 canvas. A rack is a 400 px island with 537 px of nothing on the left and 552 px on the right. An equipment page is empty below y=432 until a jack is chosen. The empty part is the page colour, which is the darkest of the paper greys, so the emptiness reads as a grey slab.

![Patching, acceptance data](ui-second-look/physical-patching-one-acc-light-1536.png)

**2. Grey on grey: the structure cannot be seen.** Page, well, plate and free jack are four neighbouring greys: `#e4e5e7`, `#dadde1`, `#c9ccd1`, `#686d73`. Well against page is 1.08:1. Plate against well is 1.18:1. Panel against page is 1.14:1 and its border is 1.37:1. Only the dark jack stands out, and its number is 4.71:1 at 11 px. D55 asks for text at 7:1 or more; today `--text-faint` is 5.54:1, `--route-text` 5.25:1, `--danger` 5.39:1, `--proposed` on its soft fill 5.25:1, and `--text-disabled` (3.09:1) is used for real information: the zero counts in the tree's head ([`conceptual-tree-default-acc-light-1536.png`](ui-second-look/conceptual-tree-default-acc-light-1536.png)) and six of ten toolbar actions in the Inventory ([`inventory-equipment-acc-light-1536.png`](ui-second-look/inventory-equipment-acc-light-1536.png)).

**3. The selection is the weakest mark on the screen.** A chosen jack is a 2 px ring in `--focus-ring` (`#1c5fc4`). Next to a Network A jack (`#2f6fdb`) the ring is 1.27:1. Next to a free socket it is 1.16:1. WCAG 1.4.11 asks 3:1 for a state. There are also four selection languages: a blue ring on a jack, a blue border on a rack unit, a green border on a tree card, an ink fill in lists and tabs.

**4. Long names break the screens and are said again and again.** On one equipment page the same three-level place is printed in the breadcrumb, in the meta line, in the jack's card and in the path card, and the device's own name five times (picture in 3.2). On the patching page the From header overflows into three overlapping lines, the 48-port face is cut at port 37 with no scroll cue, and at 1280 the HDF's column D is covered by the side panel (pictures in 3.1). In the Inventory a name is cut to about ten letters while three columns hold only dashes (3.6). On the rack page all three rack thumbnails read the same cut name (3.3).

**5. The controls are far from the work.** In patching, the mode switch and "Next:" are at the bottom left, Connect is at the bottom right, 1,400 px away, and the jacks are at the top left. In Changes, "Record as installed…" is below the fold at ten changes ([`plans-changes-acc-light-1536.png`](ui-second-look/plans-changes-acc-light-1536.png)), and in Review the Record button is never on screen without scrolling ([`plans-review-acc-light-1536.png`](ui-second-look/plans-review-acc-light-1536.png), `plans-review-filled-acc-light-1536.png`). The tree's head is a card in the top left corner, away from the tree.

**6. Nothing is more important than anything else.** Almost all text is 12 to 14 px in one weight. The facts a person came for ("5U used · 7U free", "21 free", "3 problems") are the same size and grey as the chrome. At the same time black is everywhere: on the patching page four black pills (Pairs, Front, One at a time, Connect) compete, and only one is the action. The hardware is flat: the demo's rack had a shadow and its bench an inner shade; the built rack and faces have neither.

Smaller things, same family: forms stretch inputs to 1,460 px (`physical-switch-edit-details-acc-light-1536.png`); the dock's lists use 49 px a line; in Installed each draft is a 145 px card with two stacked buttons (`plans-recorded-toast-acc-light-1536.png`); notes like "Installed is read-only. Open a plan to add a rack." float under the content on three pages.

**What is already good and stays:** the Trace page (`trace-one-route-acc-light-1536.png`) and the path card are the best screens: dense, ordered, the hardware carries the meaning. Find anything is clear ([`frame-find-results-acc-light-1536.png`](ui-second-look/frame-find-results-acc-light-1536.png)). The amber plan edge is unmistakable. Dark reads better than light because the hardware separates from the chrome (`physical-hdf-pigtails-acc-dark-1536.png`). The proposals below move the other screens toward what the Trace page already does.

---

## 2. Principles to adopt

Each principle names where it came from and why it fits here. Principles and patterns only; no product's look is copied.

| # | Principle | Source | Why it fits Net-Top |
| --- | --- | --- | --- |
| P1 | **The work fills the screen; the chrome steps back.** | Figma's UI3 redesign: "We aimed to focus the canvas less on our UI and more on your work", panels that take less room [S1]. Linear's redesign: "reduce visual noise, maintain visual alignment, and increase the hierarchy and density" [S2]. | The work here is a faceplate, a rack or a tree. It should take the room the screen has. |
| P2 | **Draw the hardware as it is, and let it show its state.** | Sunbird's rack-diagram guidance: devices to scale, front and back, "visualize your assets in color by any attribute you track", capacity at a glance [S3]. NetBox draws rack elevations as images with unit numbers and device pictures (release notes 2.7) [S4]; a hosting guide to its elevation says devices are coloured by role [S5]. | Our rack blocks say only a name and a type. A strip of port dots on each block shows how full it is without opening it. |
| P3 | **Both ends side by side; one gesture from port to port; the path on demand.** | Device42's patch panel layout: "both panels are displayed side by side", hovering a port highlights its path, and a connection is a drag from one port to the other [S6]. | That is our patching page. The pattern says the two faces are the page, so they get the room and the controls sit between them. |
| P4 | **Planned work always looks different from installed work.** | PATCH MANAGER: work orders show what is installed, planned or to be removed, and planned changes are highlighted in the drawings [S7]. | We have this (amber, dashed). Use it for the pending cable in patching too: it is a proposed thing. |
| P5 | **Contrast is a design input: darker text in light, fewer and wider steps.** | Linear: "increase the overall contrast", text and icons "darker in light mode and lighter in dark mode", themes built from a base, an accent and a contrast value [S2]. | Our light greys are too close. Fewer greys, further apart. |
| P6 | **A state must be 3:1 against what is next to it; a focus or selection mark is at least a 2 px perimeter.** | WCAG 2.2, 1.4.11 Non-text Contrast (AA) [S8] and 2.4.13 Focus Appearance (AAA, used here as a yardstick) [S9]. | This is a number the selection ring can be checked against. Today it is 1.2:1. |
| P7 | **One row-height scale: 24, 32, 40, 48.** | IBM Carbon's data table sizes; its batch-action bar appears on selection in place of the toolbar [S10]. | Lists in the dock use 49 px; the Inventory 34 px. One scale, and actions on many rows appear only when rows are ticked. |
| P8 | **General first, then detail; colour means the same thing everywhere; a screen answers a question.** | Grafana's dashboard practices: "Dashboards should reduce cognitive load, not add to it", "tell a story or answer a question", from general to specific, one meaning per colour [S11]. | A page head should answer "how full, how many, any problem" in numbers before the drawing. |
| P9 | **A name is said once per screen.** | Ours, from the owner's complaint; in the spirit of [S2]. | The breadcrumb says where; the title says what. Inside the page a device or place is not named again in full. |
| P10 | **One box finds things and does things.** | Linear's command menu: Cmd/Ctrl K "to open pages or run actions without leaving your keyboard" [S12]. | Find anything already finds. Later it can also run actions ("Open plan…", "Problems"). Not for the 4c demo. |

Checked and not used: dcTrack's 3D views [S13] (a campus network team reads elevations, not rooms); RackTables and Ralph (their public pages add nothing beyond P2).

---

## 3. Screen by screen

Cost: **S** = CSS and markup in one feature, a day or less. **M** = one feature's layout or a new thin component, two or three tasks. **L** = a page rebuilt.

### 3.0 The shared changes (apply to every screen)

These five are named here once and referred to below.

- **A. The selection rule (S).** One mark for "chosen" everywhere: an ink key. On a jack: fill `--select-fill` (new, `#fafafa` light, `#dce3e8` dark), number `--text`, border 3 px `--select` (new: `--g12`), the network kept as a 4 px bar along the bottom and the link light. On a rack unit and a tree card: outline 3 px `--select`, offset 2 px. On a row: `--surface-selected` with a 3 px `--select` bar at its start. Contrast in light: border against the plate 11.48:1, key against a free socket 10.98:1, against a Network A jack 4.55:1. `--focus-ring` stays blue and is only the keyboard focus.
- **B. The segmented control (S).** Tabs and two-way switches stop being black pills. Track `--surface-sunk` with a 1 px `--border`; the chosen segment is `--surface` with `--shadow-1`, text `--text` at 600; the others `--text-muted` (7.98:1 on the track). Height 28 px as now. The ink fill is kept for the one primary action of a screen.
- **C. The facts strip (S).** The page head's meta sentence becomes three to five facts, each a value in `--type-card` (16 px, 600) over a label in `--type-small` (`--text-faint`), 24 px apart, on the title's line. No new type size. The place is not in the strip: the breadcrumb says it.
- **D. Hardware has depth (S).** Racks and faces get a 1 px `--hw-rim` border and `--shadow-2`; tree cards and page cards get `--shadow-1`. The well tone behind a face goes: the plate sits on a `--surface` panel.
- **E. Forms have a width (S).** A form is at most 720 px wide, in a panel with 24 px padding, fields in `.field-grid`. A one-number field is 96 px.

### 3.1 Patching

![Patching with long names, 1536](ui-second-look/physical-patching-he-light-1536.png)
![The same at 1280](ui-second-look/physical-patching-he-light-1280.png)

**What is wrong.** Everything in section 1 at once. The faces are drawn with 28×30 px jacks and 11 px numbers although the same faces are drawn with 56 px jacks on the equipment page (3.2). They do not fit: the 48-port face is cut at port 37 and the HDF is covered at 1280. Cabled jacks are toned to `#445674`, 1.42:1 from the free ones, so "cannot be clicked" and "can be clicked" look alike. The far-end ring is a blue dash on grey. The From header overflows. The right panel (270 px) is two headings and two sentences. The bottom bar holds the page's only controls, split to both corners, and "Next:" spends 800 px on two full names. In dark the picture is the same with better hardware ([`physical-patching-he-dark-1536.png`](ui-second-look/physical-patching-he-dark-1536.png)).

**The change (L).**

```text
┌ Patching · plan name                                  Pairs|Pigtails   × ┐  44
├ One at a time|Range   [EDGE-17 · 13] ─ ─ ▸ [HDF-01 · 1A/2 front]  Connect ⏎   Undo last   Done ┤  56
├ From  EDGE-17                      │ To  HDF-01 ▾  177 free        Front|Rear ┤  40
│      Rack A03                      │     Rack SM01                            │
│  ┌ fitted face, full column ─────┐ │  ┌ fitted face, full column ─────────┐  │  auto
│  └───────────────────────────────┘ │  └───────────────────────────────────┘  │
├ Made here (3)                                                                 ┤
│  EDGE-17 · 11  →  HDF-01 · 1A/1 front      cable label            Undo        │  32 a row
└───────────────────────────────────────────────────────────────────────────────┘
```

- **The connection bar** replaces the bottom bar and sits directly above the faces, 56 px, `--surface`, border-bottom `--border`. Left to right: the mode switch (B); the pending pair as two chips joined by a dashed amber line (the From chip solid, the To chip `chip.proposed`); **Connect** (the one ink button) right after the pair; then, pushed right, Undo last and Done. A chip shows the device's name cut at 220 px and the port; the whole name is its tooltip. No place in the chips.
- **The right panel goes.** "Made here" becomes a table under the faces, the full width, 32 px rows: From port, To port, label, Undo. Hovering a row lights its two jacks. In Range mode the same table lists the pairs before Connect. Each face gets about 750 px instead of 620 px.
- **Each column's head** is two lines in 40 px: "From" or "To" in `--type-small`, the name in `--type-card` cut with `name-cut`; under it only the rack's name in `--type-small` `--text-faint`, one line, the whole path in the tooltip. This ends the overflow.
- **The faces are fitted** with the rule the equipment page already uses (`--t-jack-fit`, `--jack-max` 56 px, `--jack-readable` 18 px): a 24-port face draws 48 px jacks, a 48-port face about 28 px jacks, in the column's width. Below 18 px the face scrolls sideways with a visible scrollbar and a 24 px fade at the cut edge. Nothing is ever covered.
- **Jack states on this page only** (the page asks "which one can I click"):
  - can be chosen: the socket, `--socket` `#353a41`, number `--socket-ink` (10.98:1);
  - cannot (already cabled): new `--jack-off` `#b4b9bf`, flat, no well, number `--steel-7` (6.07:1), a 3 px bar in its network's colour along the bottom; 5.80:1 from a free socket, so the two can no longer be confused;
  - chosen From: the ink key (A);
  - next To: fill `--proposed-steel-bg`, 2 px dashed `--proposed` border (4.92:1 on the plate; the fill is 9.38:1 from the sockets around it);
  - made here: the same amber fill with a solid border, on both faces.
- The far-end picker (`physical-patching-far-picker-acc-light-1536.png`) stays as it is, 480 px wide under the To head.

### 3.2 An equipment page (switch, panel, HDF, router, server)

![A switch with a port chosen, long names](ui-second-look/physical-switch-port-he-light-1536.png)
![A switch, nothing chosen](ui-second-look/physical-switch-page-acc-light-1536.png)

**What is wrong.** With long names the head is three full lines of the same words: the breadcrumb, the title with the neighbours' buttons, and a meta line that repeats the whole place. The face's label strip says the name again, cut. Connects to names the rack, and its count is pushed off the edge. The jack's card says the device's name again and prints the peer's place with each "›" on a line of its own. The path card's header says the name a fifth time. With nothing chosen (second picture) the page is empty from y=432 down: a one-line "Path" bar and 400 px of page. The chosen port 1 in the first picture is hard to find: its ring is the 1.27:1 blue.

**The change (M).**

- **Head:** the breadcrumb stays and is the only place the path is written. The title is the name, up to two lines. The meta sentence becomes the facts strip (C): `48 ports` · `36 free` · `1U` · `Access` · `● Network A`. "Edit details" becomes a button in the actions, before "Open in inventory". The neighbour buttons become two 28 px icon buttons (‹ ›) with the names in their tooltips.
- **Face:** as now, fitted, with D. On its own page the label strip shows the model and the port count, not the name. The legend moves to one line inside the face panel's foot in `--type-small`.
- **Under the face, when no jack is chosen: the ports table** in place of the empty Path bar. One 32 px row a port: port, state, cable label, far end (name and port), network. It is the Inventory's "Ports and positions" for this device. A row click chooses the jack, and the other way round. Sorted cabled first. This fills the page with the answer to "where does each port go".
- **When a jack is chosen:** the path card takes the table's place as now, and the table follows it.
- **Side column** (340 px): Connects to keeps the device name and the count; the rack name moves to the tooltip. The jack's card drops the device line. "Go to peer" is two lines: name and port; then the rack only, one line, cut.
- **HDF rear in Pigtails** ([`physical-hdf-rear-position-acc-light-1536.png`](ui-second-look/physical-hdf-rear-position-acc-light-1536.png)): at this size the jacks show "9/1" cut at the edge. D61 (c) says a jack under 26 px shows only the first fiber. Listed as a defect below.

### 3.3 A rack

![A rack alone, long names](ui-second-look/physical-rack-he-light-1536.png)
![A rack with a unit chosen](ui-second-look/physical-rack-unit-chosen-acc-light-1536.png)

**What is wrong.** Alone, the rack is a centred island; when a unit is chosen it jumps 510 px to the left edge (compare the two pictures). A block says a name and "Switch · 48 ports" and nothing about its state. The thumbnails of the node's three racks all read the same cut name. The second picture is the densest good screen of Physical, but the chosen unit is a thin blue border and the page has three black buttons.

**The change (M).**

- **The rack is always on the left**, at x=24, 400 px alone and 300 px beside a chosen unit (D61's sizes unchanged), with D. It no longer moves when a unit is chosen.
- **Alone, the right side lists the rack**: a table, 32 px rows, top unit first: unit, name, type, ports used of total as a 60 px meter, network. A row click chooses the unit, as a block click does. The head's meta becomes the facts strip: `42U` · `5U used` · `37U free` · `largest gap 33U (U1–33)`.
- **Port dots on a block:** the right half of a 1U block shows one 5 px dot a port (`--rack-plate-dot`, drawn today only on the printed sheet), in its network's colour when cabled and `--socket` when free, in one or two rows. A 48-port switch is 24×2 dots, 190 px. The name keeps the left half.
- **Thumbnails:** 120 px wide, the name on two lines (clamp), the whole name in the tooltip; the chosen one marked with A, not green (green is the route).
- The chosen unit uses A. "Open page" stays the ink button; "Print sheet" stays outlined.
- "Double-click a unit to open its page." moves into the empty state of the right side.

### 3.4 A node, a site, the sites

![A node with three racks, long names](ui-second-look/physical-node-he-light-1536.png)
![The sites](ui-second-look/physical-sites-acc-light-1536.png)

**What is wrong.** Rack names wrap to three lines. Each mini rack is drawn to its real height, so a 42U rack is a tall empty box and the cards have three heights. The fact line is small grey text. The pages use a third of the width. "Installed is read-only…" floats under the cards.

**The change (S to M).**

- **Rack cards:** one size, 220×300 px. The name is two lines at most (`--type-card`). Under it a 6 px used/free bar (used `--steel-6`, free `--steel-2`) and "5U used · 37U free" in `--type-dense` `--text`. The mini rack is scaled to a fixed 180 px height whatever its U, with the port dots of 3.3 at mini size. D on the card.
- **The cards fill the row:** `grid-template-columns: repeat(auto-fill, minmax(220px, 1fr))`, capped at 320 px a card.
- **Sites:** the same card with facts as numbers: `3 nodes` `5 racks` `11 equipment` in the facts style (C), the network chips below.
- **The read-only notes go.** The header already says Installed. The disabled Add on the rail keeps its tooltip.
- **A site's node map** (`physical-site-acc-light-1536.png`): keep. Cards get D; the explanation card top left becomes a "?" button with a popover.

### 3.5 The conceptual tree, its head, the Details panel

![The tree as it opens](ui-second-look/conceptual-tree-default-acc-light-1536.png)
![A node chosen, long names](ui-second-look/conceptual-tree-node-he-light-1536.png)

**What is wrong.** The tree is small and centred in a big dotted field; its head is a 280×196 card in the corner, 100 px in from the rail for no visible reason. Zero counts are in the disabled grey (3.09:1). Cards are flat boxes of one size and weight. When the dock opens the tree is pushed right and the Nodes column leaves the screen (`frame-dock-explore-acc-light-1536.png`). In the Details panel a long name is cut to one line in the title and the uplinks of a switch are pushed off the right edge (second picture: "→ AG"). Dark works well here ([`conceptual-node-drawer-acc-dark-1536.png`](ui-second-look/conceptual-node-drawer-acc-dark-1536.png)).

**The change (M).** D40 and D41 are untouched: one tree, one network, left to right.

- **The head becomes a strip** across the top of the canvas, 44 px, `--surface`, border-bottom: the network's dot and name; the counts ("Backbone 1 · Aggregation 3 · Nodes 1 · Switches 1"); the problem kinds as chips, a non-zero kind in `--warn-text` at 600 on `--warn-soft`, a zero kind in `--text-faint`; ‹ 1 of 3 ›; at the right, Key and Tree | List (B). Same content as D64, one line instead of a card.
- **Where the tree sits:** anchored at the top, 24 px under the strip, centred sideways, at zoom 1; a tree wider than the canvas is fitted to its width, never below zoom 0.5. No vertical centring.
- **Cards:** height 36 px (30 today), name `--type-section` (14 px, 600), `--surface`, 1 px `--border`, `--shadow-1`, a 4 px bar in the network's colour at the start (as on a rack block). Problem marks as now. Column titles in `--type-label` `--text-faint`.
- **Chosen card:** A. Its way up stays green (D40).
- **When the dock opens** the canvas pans (it does not zoom) so the tree's first column is 24 px right of the dock. Pan only, so the "never refits" rule holds.
- **Details panel:** the title wraps to two lines. A switch row is two lines: the name, then "→ AGG-15" under it. The place under the title is one line, cut, whole in the tooltip.
- **List view** (`conceptual-list-acc-light-1536.png`): 32 px rows, the same 4 px network bar; nothing else.

### 3.6 The Inventory

![Equipment](ui-second-look/inventory-equipment-acc-light-1536.png)
![Equipment, long names](ui-second-look/inventory-equipment-he-light-1536.png)
![Two rows ticked](ui-second-look/inventory-batch-two-rows-acc-light-1536.png)

**What is wrong.** The toolbar shows ten actions; six are grey until a row is ticked, then the selection squeezes in at the far right with a wrapped explanation under it (third picture). Role, Node and Rack are cut ("Aggreg…", "Main Distrib…", "Rack C…") while Model, Serial number and Status are dashes in every row. With long names the Name column shows about ten letters and Site, Node and Rack show the cut tails of three long names. In a plan the Proposed chip squeezes the name to one letter (`inventory-equipment-plan-acc-light-1536.png`: "F…", "L…"). The chosen list is a black block.

**The change (M).**

- **Two bars, not one.** The toolbar keeps what acts on the list: Add in a plan, Refresh, Export to CSV, Edit columns. Actions on rows (Open details, Show on map, Show in Physical, Edit details…, Set model…, Delete…, Print labels…) appear in a **selection bar** that takes the filter row's place while rows are ticked: 40 px, `--surface-selected`, "2 selected · Clear", then the actions, then the reason an action is off as its tooltip and one `--type-small` line at the bar's end.
- **Columns by content.** Name is at least 200 px and takes the spare width. Site, Node and Rack become one **Place** column (the `PlacePath` pieces, cut from its start so the rack always shows, whole in the tooltip); the three stay as filters, as groupings and in Edit columns. A column with no value in any row of the list is hidden by default, with a line under the table: "3 empty columns hidden · Show". Role is wide enough for "Aggregation".
- **A proposed row** is marked by a 3 px `--proposed` dashed bar at the row's start and `--proposed-soft` behind the first cell; the chip shows only when the name has 200 px. The name never shrinks below 120 px.
- **Rows** 32 px (34 today). Head row `--surface-sunk`, labels `--type-label` `--text-muted`.
- **The lists rail:** the chosen list is `--surface-selected` with a 3 px `--select` bar, text 600: close to the demo's own rule (a light fill with a 3 px ink bar, `.lists button[aria-current=true]`).
- The value picker, pills, saved views, group by and the edit sheet (`inventory-value-picker-…`, `inventory-pill-…`, `inventory-saved-view-…`, `inventory-group-by-…`, `inventory-batch-edit-details-…`) keep their layout and take B and E.

### 3.7 Changes, Review, the drafts

![Changes with ten changes](ui-second-look/plans-changes-acc-light-1536.png)
![Review](ui-second-look/plans-review-acc-light-1536.png)
![The drafts and recorded plans in Installed](ui-second-look/plans-recorded-row-acc-light-1536.png)

**What is wrong.** A change is a 49 px line; ten fill the dock and push "Record as installed…" off the screen. Review is a five-part form in a 380 px column: the check, the list, the warning, the note, the name, and the button last, never visible without scrolling. In Installed each draft is a tall card with "Open in Plan" and "Delete draft…" stacked. With long names a removed panel's line wraps to four lines (`plans-changes-remove-panel-he-light-1536.png`).

**The change (M).**

- **Changes list:** 32 px rows, one line: the name at 600, the rest (`Router · Rack A03 U3`) in `--text-muted`, cut; Undo is a 24 px icon button at the row's end, always there. Group heads stick to the top while their group scrolls. A long name wraps to two lines at most.
- **A pinned foot:** the dock's foot, 64 px, border-top, always shows "Record as installed…" (ink, full width less 24 px) and "Delete draft…" as a 28 px icon button beside it.
- **Review becomes a page**, like the Trace page: "← Back", the title "Record "name" as installed", two columns. Left (flexible): the check result and the changes, grouped, 32 px rows. Right (360 px, pinned): "Only record what is physically done.", the note, Recorded by, and the Record button, always on screen. A conflict block (`plans-stale-conflicts-acc-light-1536.png`) sits at the top of the left column.
- **Drafts in Installed:** one 40 px row a draft: name, "10 changes", the "Installed changed" chip, "Open" (outlined), and a ⋯ menu with Delete draft…. Recorded plans: one 40 px row, the changes on demand.
- The cut warning ("This cuts 1 circuit…", `plans-removal-cuts-way-up-acc-light-1536.png`) and the stale card (`plans-stale-card-acc-light-1536.png`) are clear; they keep their look.

### 3.8 Forms: edit details, move, duplicate, the add box

![Duplicate](ui-second-look/physical-duplicate-acc-light-1536.png)

**What is wrong.** The form spans the whole page, 1,480 px: a one-digit "how many" field is 1,460 px wide. It also runs to the rail's edge with no padding. Move (`physical-move-acc-light-1536.png`) and Edit details (`physical-switch-edit-details-acc-light-1536.png`) stretch the same way. The add box (`physical-add-box-acc-light-1536.png`) is right: small, at the unit, dashed.

**The change (S).** E for all three. The dashed amber frame of a form that adds something stays.

### 3.9 The frame, Find, Settings, the status line

**What is wrong.** Little. The header has two black pills (the view, Installed) beside the amber Plan (`frame-dock-closed-acc-light-1536.png`). The saved message in the status line is cut mid-sentence (`plans-recorded-toast-acc-light-1536.png`). Find's results are good ([`frame-find-results-acc-light-1536.png`](ui-second-look/frame-find-results-acc-light-1536.png)).

**The change (S).** B for the header's switches. The status line's message takes the free width and cuts with "…", whole in the list a click opens (D57). Rail, dock, Settings and the shortcuts sheet (`frame-settings-…`, `frame-shortcuts-…`) take only the new tokens.

### 3.10 Trace, device models, networks, history, the states

- **Trace** ([`trace-all-routes-acc-light-1536.png`](ui-second-look/trace-all-routes-acc-light-1536.png); `trace-one-route-…`; `trace-route-chip-…`): the model for the rest. One defect: the rack's name under a place frame is half hidden behind the plate ("Rack A03" at the top of each frame). Takes A and D. **S.**
- **Device models** ([`models-models-page-acc-light-1536.png`](ui-second-look/models-models-page-acc-light-1536.png)): good. The preview face is the one place the model's real layout shows; it takes D. **S.**
- **Manage networks, History** (`networks-manage-networks-…`, `history-equipment-history-…`): fine in the dock; rows to 32 px. **S.**
- **Loading, load failed, refresh failed, no match** (`states-loading-…`, `states-load-failed-…`, `states-refresh-failed-…`, `states-inventory-no-match-…`): plain and truthful. No change.

### Defects found on the way (listed, not designed)

1. Patching: the From header's place overflows into three overlapping lines ([`physical-patching-he-light-1536.png`](ui-second-look/physical-patching-he-light-1536.png)).
2. Patching: a 48-port face is cut at port 37 with no scroll cue; at 1280 the HDF's column D is covered ([`physical-patching-he-light-1280.png`](ui-second-look/physical-patching-he-light-1280.png)).
3. Duplicate and Move: the form has no left padding and touches the rail; in Move the "Site" label meets the rail's caption (`physical-duplicate-…`, `physical-move-…`).
4. Server pages: the face's label is cut to two letters, "2 ports" wraps, the group title reads "Port 1-Po…" ([`physical-server-page-acc-light-1536.png`](ui-second-look/physical-server-page-acc-light-1536.png); `physical-half-unit-page-…`).
5. Plan tree: a router's card has no name and its text is cut by the card's edge ("Router · +1 network", [`plans-plan-tree-acc-light-1536.png`](ui-second-look/plans-plan-tree-acc-light-1536.png)).
6. Inventory in a plan: the Proposed chip cuts the name to one letter (`inventory-equipment-plan-…`).
7. Status line: the saved message is cut mid-sentence (`plans-recorded-toast-…`).
8. Equipment page, long names: the Connects to count is clipped at the edge; in the jack's card each "›" is on its own line ([`physical-switch-port-he-light-1536.png`](ui-second-look/physical-switch-port-he-light-1536.png)).
9. HDF rear, Pigtails, small jacks: "9/10" is cut to "9/1" ([`physical-hdf-rear-position-acc-light-1536.png`](ui-second-look/physical-hdf-rear-position-acc-light-1536.png)); D61 (c) says the first fiber only.
10. Trace: the rack's name is half hidden behind the first plate of each frame (`trace-all-routes-…`).
11. For the coordinator, not the product: `frame-dock-details-empty-…` shows AGG-03's card, not an empty Details panel.

---

## 4. The colours

### 4.1 Light: "daylight", second pass

D55's words hold: neutral, no tint, off-white panels on a light grey page, never pure white, never black panels, light aluminium hardware with darker sockets, colour only from networks, the route, the lights and the plan. The change is the steps between the greys and the coloured text that misses 7:1.

Ratios are against `--surface` unless another ground is named.

| Token | Now | Proposed | Ratio now | Ratio proposed |
| --- | --- | --- | --- | --- |
| `--g3` (`--surface-page`) | `#e4e5e7` | `#e9eaec` | surface 1.14 | surface 1.15 |
| `--surface` | `#f3f3f4` | `#fafafa` | | |
| `--g1` (`--surface-sunk`) | `#ebecee` | `#f0f1f2` | | |
| `--g2` (`--surface-hover`) | `#e7e8ea` | `#ecedef` | | |
| `--g4` (`--border-subtle`, pressed) | `#dcdee1` | `#e1e3e6` | | |
| `--g6` (`--border`, dots) | `#cfd2d6` | `#c3c7cc` | 1.37; on page 1.20 | 1.63; on page 1.41 |
| `--g7` (`--border-strong`) | `#9a9fa6` | `#868b93` | | 3.28 |
| `--g8` (`--text-disabled`) | `#868b92` | `#7b8087` | 3.09 | 3.81 |
| `--g9` (`--border-field`) | `#72777e` | `#6b7077` | 4.07 | 4.78 |
| `--g10` (`--text-faint`) | `#5d6269` | `#51565d` | 5.54 | **7.09**; on page 6.14 |
| `--g11` (`--text-muted`) | `#41454b` | `#3d4147` | 8.70 | 9.84; on page 8.53 |
| `--g12` (`--text`) | `#17191c` | same | 15.88 | 16.88; on page 14.63 |
| `--surface-selected` | `#dfe3e9` | same | | |
| `--steel-1` (plate) | `#c9ccd1` | `#cdd1d6` | on its well 1.18 | on the panel 1.47 |
| `--hw-rim` | `#767a7f` | `#6a6f76` | | on the panel 4.85; on the plate 3.30 |
| `--steel-6` (U numbers) | `#50555c` | `#464b52` | on plate 4.67 | on plate 5.73 |
| `--steel-7` (text on steel) | `#3a3e44` | `#33373c` | on plate 6.68 | on plate **7.81** |
| `--socket` | `#686d73` | `#353a41` | on plate 3.24 | on plate 7.47 |
| `--socket-ink` | `#f3f3f4` | `#fafafa` | on socket 4.71 | on socket **10.98** |
| `--socket-rim` | `#686d73` | `#23272c` | | |
| `--jack-off` (new; a jack that cannot be chosen) | toned fill `#445674` | `#b4b9bf` | from a free socket 1.42 | from a free socket 5.80; its number (`--steel-7`) 6.07 |
| `--select` (new) | `--focus-ring` `#1c5fc4` | `#17191c` | from Network A 1.27; from a socket 1.16 | on plate 11.48 |
| `--select-fill` (new) | none | `#fafafa` | | from a socket 10.98; from Network A 4.55 |
| `--danger` (text) | `#b8312a` | `#9d2620` | 5.39 | **7.37** |
| `--danger-solid` | `#b8312a` | `#9d2620` | white on it 5.98 | white on it 7.69 |
| `--route-text`, `--success` | `#137443`, `#127a43` | `#0e6338` | 5.25 | **7.03** |
| `--proposed` | `#8f5600` | `#7a4900` | 5.25 on `--proposed-soft` | **7.24**; 6.61 on its soft fill; 4.92 as a ring on the plate |
| `--warn-text` | `#8f3209` | same | 7.21 | 7.66 |
| `--route` (lines, borders) | `#16834a` | same | on page 3.80 | on page 3.98 |
| `--focus-ring` | `#1c5fc4` | same | | 5.78; on page 5.01 |
| `--tape`, `--steel-hi`, `--on-ink` | `#f3f3f4` | `#fafafa` | | |

Kept as they are: the network colours (stored, the same in both themes; white on Network A is 4.75:1, on Network B 4.59:1), `--link-light`, `--fault-light`, `--warn`, the soft fills, `--plan-band`, `--plan-edge`, the shadows' values.

What the numbers buy: every text colour that carries information reaches 7:1 on a panel; a free socket's number goes from 4.71 to 10.98; a selection goes from 1.2 to more than 4.5 against anything beside it; a panel's border goes from 1.37 to 1.63 and a control's from below 3 to 3.28 (WCAG 1.4.11).

What they do not buy: panel against page stays about 1.15:1. No pair of light neutrals can do better. Structure comes from the borders, from D (rim and shadow) and from filling the page (section 3), not from the fills.

`--text-disabled` (3.81:1) is used only for a control that is really off. A zero count and a quiet label use `--text-faint`.

### 4.2 Dark: adjustments only

Dark is in better shape: text 13.33:1, hardware set apart by its rim (`--socket-rim` 4.04:1 on the plate). Five changes:

| Token | Now | Proposed | Ratio now | Ratio proposed |
| --- | --- | --- | --- | --- |
| `--g11` (`--text-muted`) | `#9aa5af` | `#a3aeb8` | 6.89 | **7.66** |
| `--g10` (`--text-faint`) | `#828c95` | `#8a949d` | 5.05 | 5.60 |
| `--g8` (`--text-disabled`) | `#535a63` | `#6b737c` | 2.48 | 3.59 |
| `--g6` (`--border`) | `#2b3036` | `#373d45` | 1.30 | 1.58 |
| `--g7` (`--border-strong`) | `#434a52` | `#606872` | | 3.06 |
| `--socket` | `#262b31` | `#2c3239` | on plate 1.40 | on plate 1.54 (the rim does the work) |
| `--socket-ink` | `#c3ccd6` | `#dce3e8` | 8.78 | 9.98 |
| `--jack-off` (new) | toned `#445674` | `#14171a`, number `--steel-7` | from a socket 1.92 | number 6.26 |
| `--select` / `--select-fill` (new) | `#dce3e8` ring | `#ffffff` / `#dce3e8` | from Network A 3.67 | ring from Network A 4.75; key from a socket 9.98 |

`--text-faint` in dark stays under 7:1 (5.60); it is used for labels beside a value, never for the value. The next-To jack in dark is recognised by its `--proposed` dashed ring (6.94:1 from a socket), not by its fill.

### 4.3 Enforcing it

`theme.test.ts` already guards the tokens. Add the pairs of 4.1 and 4.2 marked bold, plus the selection pairs, as contrast assertions, so a later change cannot drop them.

---

## 5. Locked decisions a proposal would reopen

Nothing here touches **D40** (one left-to-right tree), **D41** (one network on the canvas), **D57** (rail, dock, page, Find, the status line) or **D33/A2's** token rule (every value is a token in `theme.css`) and type scale (no new size). Each item below needs the owner's yes.

| # | Decision | What would change | Options | My pick |
| --- | --- | --- | --- | --- |
| R1 | **D43**, patching: "Made here are a side column, and one bottom bar always shows the mode, count, Undo last, Done and Connect". | 3.1: the bar moves above the faces; Made here becomes a table under them. | (a) keep; only fit the faces and fix the colours. (b) the bar on top, the side column kept. (c) as 3.1. | **(c).** (a) leaves the controls about 670 px below the jacks, which is the owner's own complaint. |
| R2 | **D33**, kept by D55: "Buttons, tabs and selection are ink". | B: a chosen tab is a raised light segment with ink text, not an ink fill. | (a) keep ink-filled tabs. (b) raised segments; ink fill for the primary action only. | **(b).** Four black pills on one screen hide the one that acts. |
| R3 | **D33**: "Shadows only on floating things". | D: `--shadow-1` on cards, `--shadow-2` and a rim on racks and faces. | (a) keep flat. (b) hardware only. (c) hardware and cards. | **(c).** The approved demo of D55 drew both this way; the build dropped it. |
| R4 | **D55**'s values approved in the demo (`--danger`, `--route-text`, `--proposed`, the greys, the socket). | 4.1: darker coloured text, wider grey steps, a darker socket. | (a) keep the demo's values and drop "7:1" for coloured text. (b) 4.1 as written. | **(b).** D55 itself says 7:1; today's values miss it. |
| R5 | **D52**: every page has "a short meta line beside" its title. | C: the meta sentence becomes a facts strip; the place leaves it. | (a) keep the sentence, only remove the place. (b) the facts strip. | **(b).** |
| R6 | **D50/D61** give the rack's sizes and the column beside a chosen unit; today the rack alone is centred. | 3.3: the rack always on the left; alone, a list of its units on the right. Sizes unchanged. | (a) keep centred. (b) left, with the list. | **(b).** The rack stops jumping. |
| R7 | **D45/D50**: under the face is the path card ("without a cabled jack it is one line"). | 3.2: with no jack chosen, the ports table is there. | (a) keep the one line. (b) the ports table. | **(b).** |
| R8 | **D37–D39, D64**, the Inventory's columns and toolbar. | 3.6: Site, Node, Rack shown as one Place column; empty columns hidden by default; row actions in a selection bar. Filters, pills and CSV unchanged (the CSV keeps three columns). | (a) keep columns; only the selection bar. (b) all of 3.6. | **(b).** |
| R9 | **ui-spec §7**: "Record as installed… opens a review"; today it is inside the Changes dock. | 3.7: Review is a page. | (a) keep in the dock with a pinned foot. (b) a page. | **(b).** The decision to record is the most serious click in the app and should not be made in a 380 px column. |
| R10 | The jack selection is `--focus-ring`; the tree's chosen card is green (D40 "lit"). | A: one ink selection; green stays for the way up only. | (a) keep. (b) A. | **(b).** |
| R11 | **D64**: the tree's head (counts by kind, ‹ ›, Tree \| List). | 3.5: the same content as a strip, not a card. | (a) card. (b) strip. | **(b).** Not a change of content; named because D64 describes the head. |

---

## 6. What goes into the 4c demo, in priority order

The demo is one clickable HTML file, light and dark, on the Hebrew-shaped names as well as short ones, at 1536 and 1280.

**In the demo (the owner judges these):**

1. **The palette and the selection rule** (4.1, 4.2, A, B, D) on one page of samples: a face with free, cabled, off, chosen and proposed jacks; a tab switch; a card; a rack. This is the base for the rest. (R2, R3, R4, R10)
2. **Patching** (3.1), with a 24-port switch to a panel and a 48-port switch to a 96-position HDF, one at a time and Range, three cables made. (R1)
3. **An equipment page** (3.2): nothing chosen with the ports table, and a jack chosen with the path. (R5, R7)
4. **A rack** (3.3): alone with its list and port dots, and with a unit chosen. (R6)
5. **The tree** (3.5): the head strip, the cards, a chosen node with the dock open. (R11)
6. **The Inventory's Equipment list** (3.6): the Place column, the selection bar, a proposed row. (R8)
7. **Changes and Review** (3.7): the dense list with its pinned foot, and Review as a page. (R9)

**After the demo is approved, built in 4c without their own demo screen** (they follow from 1): the node and sites cards (3.4), the forms' width (3.8), the frame's switches and status line (3.9), Trace, models, networks and history taking the tokens (3.10), and the eleven defects.

**Later parts, not 4c:**

- Find anything running actions (P10): part 7, with the keyboard work.
- How Hebrew type sits next to the Latin (the Hebrew face looks a size heavier beside Saira in every `he` picture) and everything right-to-left: part 8.
- Campus-size checks of the tree and the lists: no picture shows them. Before the 4c build is called done, take the 4c pictures again on the campus fixture.
- Reservations and the rear view of a rack (D61): after M5d.

---

## Sources

- [S1] Figma, "Behind our redesign: UI3": https://www.figma.com/blog/behind-our-redesign-ui3/
- [S2] Linear, "How we redesigned the Linear UI (part II)": https://linear.app/now/how-we-redesigned-the-linear-ui
- [S3] Sunbird DCIM, "Rack diagrams: why you're doing them wrong": https://www.sunbirddcim.com/blog/rack-diagrams-why-youre-doing-them-wrong
- [S4] NetBox release notes 2.7 (rack elevations as SVG with unit numbers and device images), 3.0 (SVG cable traces) and 3.3 (port colours in the trace): https://netboxlabs.com/docs/netbox/release-notes/version-2.7 · https://netboxlabs.com/docs/netbox/release-notes/version-3.0 · https://netboxlabs.com/docs/netbox/release-notes/version-3.3 . Read through search summaries, not the full pages. NetBox's rack model (units ascending or descending, half units): https://netboxlabs.com/docs/netbox/models/dcim/rack/ and https://netboxlabs.com/docs/netbox/features/facilities/
- [S5] OVHcloud, "How to handle the NetBox rack elevation" (devices coloured by role, front and rear): https://docs.ovhcloud.com/en/guides/hosted-private-cloud/opcp/how-to-handle-rack-elevation . A third party's guide; NetBox's own docs did not confirm the colouring. Read through a search summary.
- [S6] Device42, "Patch panels and cable management": https://docs.device42.com/infrastructure-management/connectivity/patch-panels/patch-panel-cable-management-definitions-and-legends-2/
- [S7] PATCH MANAGER, product features: https://patchmanager.com/product-features/ . The "planned changes are highlighted" wording is from the vendor's presentation as a search summary gave it: https://patchmanager.com/wp-content/uploads/2024/06/PATCH-MANAGER-Presentation-English.pdf
- [S8] W3C, Understanding WCAG 2.2, 1.4.11 Non-text Contrast: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
- [S9] W3C, Understanding WCAG 2.2, 2.4.13 Focus Appearance: https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html
- [S10] IBM Carbon Design System, data table, style: https://carbondesignsystem.com/components/data-table/style/
- [S11] Grafana, dashboard best practices: https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/best-practices/
- [S12] Linear, "Navigating Linear" (the command menu): https://linear.app/enablement/guide/navigating-linear . Read through a search summary.
- [S13] Sunbird dcTrack, features and benefits: https://sunbirddcim.com/data-sheets/dctrack-features-benefits . Read through a search summary.

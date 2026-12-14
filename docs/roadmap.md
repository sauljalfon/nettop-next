# Roadmap

Only work that is **not done yet**, in order. What runs today is in [status.md](status.md) (its "Now / Next" box says which item below is current); decisions are in [decisions.md](decisions.md); how an item is designed, built and reviewed is in [way-of-work.md](way-of-work.md). When an item is finished, its entry moves to [history/](history/) and status.md describes what shipped.

Finished milestones (M1–M5c, M5b steps 11–13, P1, P2) and their designs, recorded answers and step tables are in [history/implementation-plan-m1-to-p2.md](history/implementation-plan-m1-to-p2.md). Explanatory paths (2026-10-14) and its design are in [history/plans/2026-10-14-explanatory-paths.md](history/plans/2026-10-14-explanatory-paths.md). The visual pass (2026-10-15) and its design are in [history/plans/2026-10-15-visual-pass.md](history/plans/2026-10-15-visual-pass.md). The conceptual map for real data (2026-10-19) and its design are in [history/plans/2026-10-18-conceptual-map.md](history/plans/2026-10-18-conceptual-map.md). The inventory view (2026-10-19) and its design are in [history/plans/2026-10-19-inventory.md](history/plans/2026-10-19-inventory.md). A more useful inventory (2026-10-20) and its design are in [history/plans/2026-10-20-inventory-more.md](history/plans/2026-10-20-inventory-more.md). Rack items (2026-11-03) and their design are in [history/plans/2026-11-01-rack-items.md](history/plans/2026-11-01-rack-items.md). Fewer trace tools (D47), Pairs | Pigtails on panels (D48), the inspector as a short card (D49, all 2026-11-24) and Physical uses the screen (D50, 2026-11-25) and their designs are in [history/plans/2026-11-24-fewer-trace-tools.md](history/plans/2026-11-24-fewer-trace-tools.md), [2026-11-24-pairs-pigtails-panels.md](history/plans/2026-11-24-pairs-pigtails-panels.md), [2026-11-24-inspector-card.md](history/plans/2026-11-24-inspector-card.md) and [2026-11-25-physical-space.md](history/plans/2026-11-25-physical-space.md).

## The workbench (current; before 2b)

**Why.** The owner (2026-11-15): "the UI is very broken and sometimes bad". A sweep of every screen and a photo of the owner's screen showed the cause is layout, not colour: on their 1920×1080 monitor at 125% (1536×864 for the browser) a tall HDF covered Patching's Connect and Done (fixed the same day, `a4a84cd`), drawers and popovers cover what is being edited, jacks are about twice the size they need, and help text and empty cards take the space. A design review by a separate session and the [workbench demo](history/demos/workbench-demo.html) followed; the owner approved the demo on 2026-11-15 ("it is perfect" for the switch, then "we can start"). The lasting rule is D43.

**Owner's answers (2026-11-15).**
- Improve the design, not only the bugs; go before 2b active devices.
- Switches: port groups as banks on one line (48 × RJ45 1G, then 4 × SFP+ 10G), uplinks marked ↑, the uplinks strip under the face. "It is perfect."
- Not fully sure how the compact HDF will look in the real app, so the compact faceplate is built first and checked on the owner's real HDFs before the rest.

**What it is** (as in the demo; sizes are the demo's):
- **Frame:** 44px header; the plan's name always visible and the header amber while a plan is open; a 48px icon rail; one **right dock** (about 380px) with tabs for the selected node or port, Inspector, Trace, Explore and Changes. It narrows the page beside it on every view, the tree included; only one is open at a time.
- **Faceplates:** HDF jacks 22×22 with 2px gaps and 11px mono numbers, no per-block caption, the row number and A–D letters stay put while the face scrolls, one scroll area per face. Switch and panel jacks 28×30; a switch's port groups are banks on one line, each with its caption; a port that reaches an AGG or BB is marked ↑. Occupied jacks are the full network colour with a white number.
- **Equipment page:** one bar with the breadcrumb (‹ › to the neighbours in the rack), Front/Rear, Open in inventory and a "⋯" menu (Print sheet, Duplicate…, Show on map, Delete…); one meta line; the face; the uplinks strip under a switch face. Selecting a jack opens it in the dock with Connect… / Connect a range… (or Disconnect…) at the top.
- **Patching:** a full page. From and To panes with a 40px head each (the far end as one button that opens Site › Node › Rack › Equipment), the faces taking the height, a side column with the numbered pairs and Made here (collapsible), and one bottom bar: mode, count, status, Undo last, Done, Connect N. Done with pairs not connected asks "Connect N and close" or "Close without connecting".
- **Conceptual:** the legend behind a Key button; a node's details in the dock, which narrows the tree.

**Parts, in order** (each designed in detail, built, reviewed and deployed on its own):
1. **Compact faceplates and the patching page:** built 2026-11-15 ([plan](plans/2026-11-15-workbench-part-1.md); what runs is in [status.md](status.md)).
1b. **HDF faces** (D44), from the owner's check of part 1 on their real HDFs (2026-11-15): "I really liked the patching part and how the switches look, but the HDFs look small." Their answers: keep the new look; HDF jacks **32px** (chosen in the demo from 24–40px); every HDF starts with its **highest row on top** ("this is not a setting, all the HDFs need to start with the highest number on top"), the cables staying on their rows; **Pairs | Pigtails** as each person's choice ("some people prefer pairs and others pigtails"), pigtails counted 1–12 within each block and shown in the same jack. Shown in [the demo](history/demos/workbench-demo.html) (HDF page and Patching); the printed sheet follows the row order too (owner, 2026-11-15). Built 2026-11-15 ([plan](plans/2026-11-15-workbench-part-1b.md); what runs is in [status.md](status.md)).
2. **The equipment page** (switch, panel, HDF, rack item) with its bar and "⋯" menu, and the port beside the face: built 2026-11-16 (what runs is in [status.md](status.md)). Owner's answer (2026-11-16): the rack drawing on the left goes; ‹ › and the breadcrumb replace it. The port panel opens only for a selected jack, with Connect… / Disconnect… first; the shared dock with tabs is part 3. [Plan](plans/2026-11-16-workbench-part-2.md).
2b. **Where things go on the equipment page** (D45): the face fits its grid, the port panel sits beside it and a tall HDF uses the window's height (built 2026-11-16, `bbc3744`); then **the path of the selected jack** drawn along the bottom as hardware, and a compact **Connects to** summary: built 2026-11-17 (what runs is in [status.md](status.md)). Owner (2026-11-16): "we are not using the space good"; a cables table was dropped ("why do I want the cables table?": the Inventory has it); front and rear side by side and free/used counts were refused; "a graph of the connections of the port you select", then of the redrawn demo "I really like it"; Connects to "smaller, depending on how many places it connects". [Plan](plans/2026-11-16-equipment-page-path.md).
3. **The frame and the one dock** (header, rail, dock tabs), applied to Conceptual and Physical. Approved 2026-11-19 from [the demo](history/demos/workbench-demo.html) ("Conceptual + dock"; the owner: "I approved it"). As in the demo:
   - **Header (44px):** Conceptual | Physical | Inventory, the network, then Installed | Plan with the plan's name always shown in a plan (the header amber), **Changes** with the plan's count, the environment tag.
   - **Rail (48px), top to bottom:** Add (disabled in Installed, "Add: open a plan first"), Explore, Trace, Inspector. An icon opens its dock tab; a second click on the open one closes the dock. On the Trace page the Trace icon shows as on.
   - **The dock (about 380px, right):** one at a time, tabs **Node** (on the tree) or **Port** (on an equipment page), Inspector, Trace, Explore, **Add** (only in a plan), Changes, and × to close (Esc too). It narrows the page beside it and never covers it. Node: the node's switches and their uplinks, Show in Physical and Find AGG / BB. Port: the jack, Connect… / Connect a range… or Disconnect… / Trace from here (in a plan), its details. Inspector: the equipment, its tags, Open in Physical / Find AGG / BB / Show on map, its ports and details. Trace: the mode, Start, Find AGG / BB, the routes (AGG first) that light in place, Clear trace and Open full page ⤢. Explore: the search and Site › Node › Rack. Add: the library (switch, panel, HDF, rack item, rack, node) for the current place, the form under it. Changes: the plan's changes grouped, each with Undo, and Record as installed…; in Installed the drafts (Open in Plan, New draft) and recorded plans.
   - **Conceptual:** the legend behind a **Key** button on the tree's toolbar; a node card's details open in the dock and the tree narrows beside it.
   **The Trace page** (D46, approved 2026-11-19 from the demo's "Trace page"; it replaces the route view over the map). Owner (2026-11-19), of the frame demo: "the only thing I don't see is the full trace page … a page that only looks the trace"; agreed it replaces the route view; then "I want the option that I can make zoom and only see the picture". As in the demo:
   - **Open:** Open full page ⤢ in the dock's Trace, and Full page ⤢ on a jack's path (cabled jacks only). The page has no dock; **← Back** returns to the page it came from. Choosing a route in the dock still lights it in place.
   - **Bar:** ← Back › Trace, the trace mode and Start, One route | All routes, Show on map, Export PNG and PDF.
   - **Left (300px):** "N routes · M mismatches · from X of Y ports", then AGG, BB and "Mismatch · another network" groups (destination · port, role or network, cable count, from … via …), then a collapsed "What each port found · N searched" (reached, mismatch, no destination, disconnected).
   - **One route:** a title (start · port → destination · port) and a line of counts (cables, equipment, racks in nodes, network); for a mismatch a note says which networks differ. The drawing: the jack path's plates (D45), each node's steps in a dashed frame named Site › Node with the rack above each plate, a cable between two nodes drawn between the frames. Then **Walk, step by step**: #, equipment and kind, Site › Node › Rack, arrives at, leaves from, start / bridge / end, Open; each cable as a thin row between.
   - **All routes:** every route (mismatches left out) with its label and Open this route; the equipment every route passes is outlined in amber, with a note above ("Every route passes …: a problem there cuts all N").
   - **Zoom:** − 100% + Fit on the drawing's corner, ⌘/Ctrl + wheel or a pinch, drag to move. Fit shows the whole drawing, never above 100% on the page (250% in Picture only); a chosen zoom stays until Fit, another route or One/All. **⛶ Picture only** hides the list, the walk and the notes and gives the drawing the whole page with one title line; Exit picture or Esc returns.
   - **Export:** PNG of the drawing (all routes in one picture with All routes) and a one-page PDF (the drawing, then the walk), with the route view's header (start → end, Installed or the plan, the date).
4. **Inventory and the rack elevation**, as density passes (rows, toolbar, the rack's overflow in a plan).

## Switch models and adding devices (current; approved 2026-11-25 from [the demo](history/demos/switch-models-demo.html), D51)

**Why.** The owner (2026-11-16), from a photo of the Add switch form: adding a switch takes too many steps, and most switches are the same few models; every port group's count, names, type, connector and speed are typed for every switch. Then (2026-11-25): the add forms feel "messy and boring", make them cleaner. A look at NetBox and Device42 (a model, a "device type", is defined once and each device copies its ports; devices are placed by dragging onto a rack unit) and at form guidance (ask only what is needed now, fill in what can be known, show a field only when it matters) shaped the demo.

**Owner's answers (2026-11-16, 2026-11-25).** The models live in the database and are made **entirely in the app** (none are loaded). Every switch, AGG and BB is added **from a model**: the Add form's port count and "+ Add port group" go. Existing switches get **Set model…**, which fills their information from a model **without touching ports or cables**, and **only fills what is empty**. Panels: 3, 6, 12 or 24 positions mostly, sometimes another count. An HDF's height is **not** derived from its rows. After Set model a plain switch's face is **split into the model's groups**. Of the demo: "its perfect". Then (2026-11-25, questions on the plan): a one-off switch also gets a model; Set model always sets the **Manufacturer and Model** details (only the ports keep "fills only what is empty"); most existing switches were typed as a first group of 48 or 24 and then the uplinks, so a switch with groups takes only a model whose groups match; renaming a model offers to update the switches that carry its old name; models can be made while a plan is open; How many stacks downward; the serial number stays a per-switch detail filled in later (not on the model). Plan: [plans/2026-11-25-switch-models.md](plans/2026-11-25-switch-models.md).

**What it is** (as in the demo):
- **A switch model** (library data, never topology, never in a plan or a trace; no revision): a name (unique ignoring case), a manufacturer, a height in U, and its port groups in order (count, name pattern with one `{n}`, first number, copper or fiber, connector, speed), 1–8 groups and 1–96 ports, the same rules as `add_equipment`'s port groups. A switch **copies** the model when it is added; editing or deleting a model never changes a switch.
- **The Switch models page** (from the Add tab's **Manage models…** or **+ New model…**; usable in Installed and in a plan, where it says "Models are shared; they are not part of the plan"; ← Back): the list (name, manufacturer · height · ports) beside the editor: Model name, Manufacturer, Height (U); **Ports, in order** as a small table with + Add a group of ports and × per group; "N ports in G groups"; **How it will look**, the faceplate drawn as you type; Save model, Delete… (a confirm saying switches keep their ports). It starts empty. **Renaming a model** offers, after Save, "N switches say C9300-48P. Update their Model detail too?": one batch of direct fixes, each change in the switch's History; a switch counts when its Model detail equals the old name ignoring case and spaces at the ends (the Manufacturer is not checked; hand-typed variants are left to Set model). In a plan it only says "Update them from Installed"; switches a draft adds keep the name they were copied with.
- **The Add tab's library:** Switches by model (each model a card: name, height, its groups), + New model…, Manage models…; Passive: Patch panel, HDF; Rack items. **Drag an item onto a free unit**, or click it and then click a free unit (a note says what is picked; Esc cancels). On a view without a rack shown, picking an item asks for Site › Node › Rack and opens that rack.
- **The small box at the unit** (in place of the add forms; Enter adds, Esc cancels; the units it will take are marked):
  - **Switch (from a model):** Name (suggested), Role **Access | AGG | BB**, Network (chosen when every switch in that rack is on one network, "like the other switches in this rack"; else the header's network when one is chosen; else Choose…), **How many** (stacked down from the unit, their names listed). The height, ports and the Manufacturer and Model details come from the model.
  - **Patch panel:** Name, Positions **3 · 6 · 12 · 24 · Other…** (1–48), How many; it starts with the last count used in the session.
  - **HDF:** Name, **Rows** and **Height (U)**, separate; they start with the last HDF added in the session, else 12 rows and 4U.
  - **Rack item:** its name (suggested as today) and height, Other's text when Other.
  - Refusals in words in the box ("Not enough free units below U20 for 3 × 1U", "EDGE-33 is already taken", "Choose its network").
- **Set model…** (a switch's ⋯ menu, Installed only, like a direct fix; in a plan disabled, "Set model in Installed"): only models with the switch's port count can be chosen, and when the switch has more than one group, only models whose group sizes match in order (48 + 4 = 48 + 4); a model that cannot be chosen says why ("its groups are 48 + 4; this switch's are 24 + 24 + 4"). **What changes** lists, before Apply: the Manufacturer and Model details, each port's name, type, connector and speed by position, and the face's groups; then "Left as typed" for every value that differs and is kept. It always sets the **Manufacturer and Model** details (a different value shows as "9300 → C9300-48P"). For the ports it **fills only what is empty**: a port field that is blank, and a port name that is still the name the app gave it ("Port {position}"). The groups are set to the model's only when the switch is still one group. Ports, their positions and IDs, cables, network, role, height and place never change. One request, all or nothing, each change in the switch's History.
- **Inventory:** with switches selected, **Set model…** does the same for each; switches whose port count or groups differ are listed and skipped.

**Builder's calls made while building (2026-11-26):** a model with no manufacturer leaves the switch's Manufacturer as it is; ports saved before positions (2026-10-11) keep their names and their one group (the server cannot rename or regroup them); Set model on many switches sends at most 500 fixes (the server's limit, about 9 switches of 52 ports) and otherwise asks for fewer; the box starts an HDF at the largest height up to the default that fits at the unit; panels and HDFs get a suggested next name when the node already has numbered ones.

**Builder's calls (confirmed by the owner 2026-11-25):** the suggested name takes the highest trailing number among the node's switches of that role and adds one, keeping the prefix and the padding (none: empty, the field focused); the switch's **Model** detail holds the model's name (no link to the model is stored); a model's height is 1–10U.

## Queue after switch models (owner's requests 2026-11-26; not designed yet)

The owner's answers from questions on 2026-11-26. Each item is designed with a demo and approved before it is built (D30), in this order. The design review and the UI research of 2026-11-25 ([history/design-review-2026-11-25.md](history/design-review-2026-11-25.md), [history/ui-research-2026-11-25.md](history/ui-research-2026-11-25.md), [its demo](history/demos/ui-refresh-demo.html)) are reference for all three.

**A. The frame on the left, one look and a dark theme: done** (D52). A1 ([plan](history/plans/2026-11-26-frame-left.md)) and A2 ([plan](history/plans/2026-12-01-look-and-dark.md)) are built, merged and described in [status.md](status.md).

**B. Trace by uplink and by rack** (owner, 2026-11-26: moved out of this queue; the trace gets its own deep dive later, "something more deep and important"; what is below is only a starting point). **Now part 6 of [M5d](#m5d--the-instrument-look-and-the-frontend-fixes)** (owner, 2026-12-06).
- **Trace uplinks** from any switch (the tree, a rack, Inventory) and from Find AGG / BB: one drawing per uplink, stacked, each headed ("Uplink 1 of 2 · Gi1/0/49 → AGG-01"); plates both pass are marked "on both". The drawing stays our own (not React Flow).
- **Trace rack**, a button on the rack level: every switch's routes, all open. Stacked drawings or one combined React Flow graph (each shared panel and AGG drawn once) is chosen from the demo, both shown on a rack of real size.

**C. Networks and racks** (approved 2026-11-26 from [the same demo](history/demos/frame-and-look-demo.html), D53).
- **Manage networks:** a cleaner add; a new network starts with the next colour; **any colour** from a picker, with a warning (never a refusal) when it is very close to another network's or to a state colour; **removal** only when nothing uses it, counting switches added in any open draft, the refusal naming them ("Used by 12 switches and by 2 switches in the draft Expansion"). Amends D27.
- **Better rack drawings,** starting from the UI research (quieter faceplates, mini racks with names and a network stripe).
- **Owner, 2026-12-02:** a node holds its racks in **rows of at most 5**, and the racks can be **arranged** on the node screen where they stand in the room (a drawing for everyone, outside any plan; not a move to another node). Of a grid of places, an order only, or free placement, the owner chose **the grid of places** (gaps stay, so the screen matches the room). C is built in two parts, each deployed on its own.

**C1. Networks** (built, merged into `main` and pushed 2026-12-06, `83a7863`; deploy, with migration 012, when the owner says; design approved 2026-12-02; [plan](plans/2026-12-02-networks.md); details settled 2026-12-06, D54).
- **Manage networks:** each row has the swatch, the name, a rename pencil and **Remove…**. **Add network** is a small form whose swatch shows the next default colour, with "It starts with the next colour, *Teal*. Change it any time with its swatch." A swatch opens a picker (any colour, or typed `#rrggbb`) with a facts line (number contrast, nearest network, nearest state colour) and warnings, never refusals: OKLab ΔE under 8 to another network, under 10 to a state colour as drawn in either theme, or neither white nor ink numbers reaching 4.5:1. **Remove…** confirms only when nothing uses the network; otherwise "Network B can't be removed. Used by 12 switches and by 2 switches in the draft Expansion. Remove those switches in a plan, or remove them from the drafts, first." (D54)
- **Rules:** migration 012 stores a colour per network, filled with exactly the colour each shows today (the six-colour list by `seq`), so nothing changes on screen. A new network gets the first of the 12 defaults that no network uses. "Uses" means installed switches plus switches added in any draft (stale drafts too); recorded plans do not count. A colour change, like a rename, is instant for everyone and touches no plan. A removal and a switch added to that network at the same moment cannot both succeed. If the shown network is removed, the header falls back to the first network.
- **API:** `POST` and `PATCH /api/networks` take `color`; `DELETE /api/networks/{id}` is 204, or 409 with the usage; the snapshot's networks carry their colour and the frontend draws from it.
- **Tests:** Go (the migration, the removal check over installed, draft and stale draft, the codes), Vitest (the warning maths), Playwright (add, recolour, a refused and an accepted removal).

**C2. Rack drawings and arranging racks** (proposed 2026-12-02; a demo of the node screen comes first, D30). **Now part 5 of [M5d](#m5d--the-instrument-look-and-the-frontend-fixes)** (owner, 2026-12-06): arranging racks stays here; the faceplate and mini-rack bullets below go into M5d's look and screens, drawn in D55's look.
- **Faceplates:** free jacks a soft grey socket instead of a white tile (changes D33's "free endpoints are white"), numbers at medium weight, the selected jack a ring outside it.
- **Rack screen:** a 4px network stripe on each block's left edge; free runs read "11–9 · 3U free". **Mini racks:** names on blocks of 2U or more, a 2px stripe on every block.
- **Node screen:** rows of at most 5 places. A rack is dragged by its name bar (a block still drags its equipment); a drop on an empty place moves it, on another rack swaps them; arrow keys do the same; an empty row at the bottom takes drops. Migration 013 stores the places per node, saved at drop (last write wins, no revision). Racks with no place fill the first free places in name order; racks only in a draft are dashed and not draggable.

**C3. Change a switch's network** (D54, 2026-12-06; not designed yet; after M5d). A plan command, not a direct fix: it changes the hierarchy and Find AGG / BB, so it is reviewed and recorded.

## M5d — The instrument look and the frontend fixes

(Owner, 2026-12-06: one milestone that brings [D55's look](history/demos/look-directions-demo.html) (direction C, light and dark) together with the [frontend research](research/reports/Frontend%20improvements%20by%20part.md), every item of which the owner agreed to; C2 and B join it as their own parts.) Next after C1. Eight parts, in this order, each with its own plan, built by implementers, reviewed, run on the remote e2e and deployed on its own. An item marked "needs the owner" in the research is designed in detail, with the owner, in the part that builds it.

1. **The defects** ([plan](plans/2026-12-06-m5d-1-defects.md); built 2026-12-07, described in [status.md](status.md)). The research's Priority 1: the 24 defects against the app's own rules (a draft with only detail edits cannot be recorded and its Changes list has no line for them; Escape on patching loses the pairs; port fixes never reach History; a half-edited model is lost; All routes exports name one route; a failed refetch replaces the workspace; dock focus; tree lines as Tab stops; the Fit button; marks and the key; the delete preview's lowercase names; Review not re-checking; New draft's Escape; Inventory losing a list's filters, blanks sorted as zero, the Problems row's missing Edit details, one label per cable, CSV formula injection; names joined into strings; "1 ports"; the route name read back by regex) and the small leftovers listed with them. Fixed in today's look; no design needed. Never lose typing (asking before discarding) belongs here too; server errors beside their field go to part 7.
2. **The look** ([plan](plans/2026-12-07-m5d-2-look.md); built 2026-12-07 on branch `m5d-2-look`, described in [status.md](status.md)) (D55). `theme.css` moves to C: graphite dark, "daylight" light (neutral off-white, no tint, text at 7:1 or more, light aluminium hardware, never black panels or pure white), **amber for plans** and blue only for networks, orange warnings, red errors, the green route; Saira Semi Condensed, served by the app (no outside font service); names as chips only on hardware and the tree, plain bold text in tables and lists; link lights on cabled jacks; a faulty jack a quiet hatch with a small red light. The theme tests and the contrast checks move with it.
3. **The frame** ([plan](plans/2026-12-07-m5d-3-frame.md); the owner's answers are D57). The dock before the page for the keyboard, with focus going into it and back; the rail its only switcher and the dock head its title; a status line (saved, plan, changes, conflicts, revision, server); **Find anything** with Ctrl K or `/` (names, IP addresses, serial numbers, cable labels, ports); **a Settings tab** (D56) on the rail in place of a Display menu: Theme (Light, Dark, Auto), Language (English, עברית), Pairs or Pigtails as the default of HDFs and patch panels, the default port numbering, one row per setting so more are added later, kept per browser until M7; the plan's amber edge under the header; the address bar keeps where you are (view, site, node, rack, equipment, side, jack); the keyboard items (the node level's mini racks, arrow keys on tabs, a `?` sheet of shortcuts, a status region for saved messages); a quiet refresh indicator and a page title that says where you are.
4. **The screens,** as the demo shows them. The tree: problems counted by kind with ‹ › stepping, the full key, Tree \| List (a text outline), dimmed cards that keep readable text, other-network dots on closed cards. Physical (**part 4a**, D61, [plan](plans/2026-12-14-m5d-4a-physical.md); built on branch `m5d-4a-physical`, described in [status.md](status.md)): how full a rack is, the node's racks in a row, one unit format, the bigger rack drawing, free halves on demand, the face polished, the path with cable labels. Left for later parts (D61): the whole-footprint drop (part 5), the keyboard and screen-reader items and the 24px jack floor (part 7), the rear view and reservations (after M5d). Inventory: pills that read "Site: Main Campus" with counts per value and Only, counts that follow the network, saved views with Update and Save as new, why a command is off, numbers aligned right, Select all N matching and a first column that stays put. Changes: a stale draft's conflicts as soon as it opens with Update draft and Drop beside them, folding groups and a find box, a removal that names who loses its only way up, why Record is off.
5. **C2, arranging racks** (below, under C2). A demo of the node screen first; the drop shows the whole footprint and where it fits; the Copy rack layout popover follows scroll and resize.
6. **B, the trace** (below, under B). Its deep dive first, then trace by uplink and by rack, with the Trace page in the new look: cables by label in the walk, "on 2 of 3" sharing marks, Hebrew-safe exports, Copy as text, and the leftover "Port to port". The research's printable route sheet and installed-vs-proposed comparison are weighed in the deep dive.
7. **The rest of the research.** The remaining Priority 2 and 3 items, each designed when it comes up (among them: one actionable "Installed is read-only" hint, labels for each end and a label-printer CSV, cable labels that count up while patching, a find box in the far-end picker, Undo as the one verb, Set model's opt-in overwrite, server errors beside their field), and the engineering work: lazy-loaded views behind an error boundary, `App.tsx` split by pure moves, narrower refetches after a direct fix, a deterministic TP-08, ESLint with the React hooks rules.
8. **The app in Hebrew** (D56; it comes right after part 4 and before M7: the order of 2026-12-14 in D61 and [status.md](status.md)). Every word of the interface in English and Hebrew, chosen in Settings, and in Hebrew the whole screen **right to left**: the rail and dock on the right, text aligned right, menus and arrows mirrored, the tree growing right to left from the backbone. Hardware stays as it is physically (a faceplate's ports in the device's own order, rack units counted from the bottom). After the screens settle, so nothing is translated twice; every screen is checked in both directions.

**Acceptance:** each part's own, in its plan; across M5d, the screens match the demo in both themes and every research item is built, designed into a later part, or set aside by the owner in writing.

## 1. The network hierarchy (the conceptual view's new purpose)

The conceptual map's overview was "only a worse version than Physical"; the owner gave the view a purpose instead: **the network hierarchy**, from the cables. Phase 1 (top to bottom, with Focus beside it) was approved on 2026-10-25 (D39) and is merged. On the realistic campus the owner then chose **one conceptual view**: a left-to-right tree where Show on map lands, with no separate Focus view. Approved 2026-10-28 from [the demo](history/demos/conceptual-demo.html); the lasting rules are D39 and D40 in [decisions.md](decisions.md).

**Owner's answers.**
- **2026-10-25:** some BB, 10–20 AGG and a few hundred access switches per network, up to about 50 nodes under one AGG. Wiring is mostly direct, a minority chained, many uplinks through long passive chains. With no BB, the top is found from the cables. Networks are chosen with chips, with no "All networks" chip.
- **2026-10-28:**
  - **Node size:** a node holds at most 12 switches, except Main Distribution, which holds the AGGs and BBs and a few access switches.
  - **AGGs:** some nodes hang under one AGG, others under a pair.
  - **Uplinks:** an access switch normally has **one** uplink. A few have a second one, to the other AGG of the pair, to a BB or to another switch.
  - **AGG to BB:** varies; one BB or both.
  - **Faults:** the marks are no uplink, chained only, another network, an AGG with no BB, and a split node.
  - **What the view answers,** in order: where a device sits, then what depends on it, then what is around it, then one port.
  - **Focus:** the separate view adds nothing the tree and its drawer cannot show, so it goes.

### Phase 2, done

The one conceptual view (the left-to-right tree, selection and drawer, no Focus) is built; what runs is in [status.md](status.md), its design and steps are in [history/plans/2026-10-28-one-conceptual-view.md](history/plans/2026-10-28-one-conceptual-view.md), and the lasting rules are D39 and D40 in [decisions.md](decisions.md).

### Phases

1. **The hierarchy replaces the overview:** done 2026-10-27 ([plan](history/plans/2026-10-26-network-hierarchy-phase-1.md); what runs is in [status.md](status.md)). It is deployed together with phase 2.
2. **One conceptual view:** done 2026-10-30 ([plan](history/plans/2026-10-28-one-conceptual-view.md); what runs is in [status.md](status.md)). Phases 1 and 2 are deployed together.
3. **Networks and size:** dropped 2026-11-01 (D41); the tree keeps showing one network. The other-network dots on closed cards are in the backlog.

## 2. More equipment

Today equipment is a switch, a panel or an HDF. **Owner's answers (2026-10-25):** the real network also has
- **rack items with no ports** (UPS, PDU, shelves, cable managers, blanks): they take units and have details, never cables, never in a trace;
- **active devices with ports** (servers, firewalls, routers, controllers): cabled like a switch, a trace can end there, shown on the tree.

Equipment outside a rack (wall outlets, access points, cameras) is not wanted now. **Order:** two items, each designed, built and deployed on its own: rack items first, then active devices.

### 2a. Rack items, done

Built 2026-11-03 (D42 in [decisions.md](decisions.md)); what runs is in [status.md](status.md), and the design, the owner's answers and the steps are in [history/plans/2026-11-01-rack-items.md](history/plans/2026-11-01-rack-items.md).

### 2b. Active devices (designed with the owner 2026-12-08; [the demo](history/demos/active-devices-demo.html) approved 2026-12-08; [the plan](plans/2026-12-08-active-devices.md))

**Why.** The real network has cabled equipment that is not a switch, and the owner is entering it now. The data must say what each box is, the tree must stay readable, and traces must stay true. **When:** next after M5d part 3, before M5d's screens (the owner, 2026-12-08: needed now, so the screens are drawn once with these devices in them).

**Until 2b lands** the owner enters routers and firewalls as BB switches (in one network, so a Find AGG / BB from their other network lists them as a mismatch), servers as access switches, a Lancast as a one-position patch panel (two Lancasts in one unit as one two-position panel), and two devices that share a unit in neighbouring units with the real half in their description. In 2b these are **deleted and added again** as what they are (the owner, 2026-12-08: a different kind of device is a new device), which means cabling them again; entering them without cables until 2b saves that work. Two devices in neighbouring units are put on their halves with Move. **The owner's choice (2026-12-08): routers and firewalls are entered now as BB switches without cables**, with "router" or "firewall" in their description; when part 1 is deployed they are deleted and added again as routers and firewalls, then cabled.

#### The devices

Every type is entered, placed, cabled, planned, recorded, listed in the Inventory and found by Find like today's equipment, and is named by its type everywhere ("Server SRV-01", never "Switch SRV-01").

| Type | Networks | On the tree | In a trace |
|---|---|---|---|
| **Switch** | exactly one | yes, as today | as today |
| **Router**, **Firewall** | **one or more, all equal** (no "main" one) | always at the top, in the BB column of **each** of its networks, tagged "Router · +1 network" | a destination like a BB: a route from **any** of its networks, never a mismatch |
| **Server**, **Other device** (with a typed "what it is", e.g. "Wireless controller"; it behaves like a server) | exactly one | never a box: counted under the switch it is cabled to ("2 servers, 1 other device") | a start like an access switch; it stops at the first active device it reaches |
| **Lancast** (a media converter, named Lancast on screen; powered, but it carries the signal one to one, so it is drawn and traced as a passive) | none | no; named among the passives of a way up | passes through like a panel position: front = copper, rear = fiber; one position per converter (a chassis has several) |

#### What the owner sees

- **The tree.** Routers and firewalls at the top of each of their networks. The node's Details list each switch with what is behind it ("2 servers, 1 other device" and their names). The tree's problem counts stay about switches only.
- **A server's way up** is two steps: "Connected to EDGE-17 port 5", then EDGE-17's own way up. **Find AGG / BB** from it says "Reaches EDGE-17 port 5 (a switch)" with **Open EDGE-17's trace**. Cabled straight to an AGG, router or firewall, that device is its way up. Cabled to two switches, it is counted on both. **Show on map** on a server, other device or Lancast selects the first switch it is cabled to (by its own port order).
- **Physical.** Two devices can share a unit, side by side, each with its name. A router's or firewall's stripe is split into its networks' colours (up to three; more is grey with "4 networks"). A Lancast's face shows **Front · copper** and **Rear · fiber**. Free space counts a free half as half a unit.
- **Adding** (the add box at a free unit): pick from **Device models** (Switch models renamed; each model has a **Type**), or Patch panel, **Lancast** (how many converters) or HDF. A device is a **full unit by default**; the **Half width** button puts it on half a unit, with **Left | Right** when both halves are free (Left first). A click on a free half opens the box with Half width already on. A router or firewall asks for its networks as ticks (at least one); a server one network; an Other device what it is.
- **The Inventory.** A **Type** column in place of Kind. A router is listed with all its networks and appears under each in the network filter. **Problems** adds a server or other device that is not cabled, and one cabled into another network's switch.
- **Networks…** (the ⋯ menu of a router or firewall, in a plan) changes its networks later with the same ticks as the add box; it keeps its ports and cables, is listed in Changes and is recorded like any change. **There is no Change type** (the owner, 2026-12-08): a device of another type is deleted and added again.
- **Move** can put a device on a half.

#### In two parts (the owner, 2026-12-08)

**Part 1, to enter the devices right:** the device types; adding them from Device models (with a Type) or as a Lancast, with Half width, a router's network ticks, a server's one network and an Other device's what it is; the type named everywhere and the Inventory's Type column; two devices per unit drawn side by side, a click on a free half to add there, free space counting halves; routers and firewalls on the tree of each network, a route from any of them, their split stripe and all their networks in the Inventory; servers and other devices off the tree, counted under their switch, with no ↑ uplink marks; the Lancast's copper and fiber sides; Set model offering only models of the device's type; a network a router uses cannot be removed.

**Part 2, soon after:** a server's way up and Show on map through its switch; Find AGG / BB from a server ("Reaches EDGE-17 port 5 (a switch)"); Networks… on a router or firewall; Move onto a half (and a drop on a free half); the Inventory's two server Problems; Duplicate keeping the type, the networks and the half; the delete preview naming the servers behind a switch; What it is changed with Edit details.

#### The rules

- **Half units:** at most two devices in a unit, one per half; a half-width device is 1U; any 1U equipment except an HDF can be half width; a full-width device never shares its unit.
- **Roles follow the type** and are stored, never guessed: a router or firewall is `backbone`, a server or other device `access`, a switch keeps the role it is given.
- **Networks:** a network that a router or firewall belongs to is in use and cannot be removed. A server cabled into another network's switch is a mismatch (a true warning).
- **Find AGG / BB keeps its rules** (the owner); only a router's or firewall's several networks change what counts as a mismatch.

#### Not in 2b

- A firewall between an AGG and access switches (routers and firewalls are always at the top).
- Changing a device's type: delete it and add it again (the owner).
- Changing a switch's or a server's network: that is **C3**.
- The bigger rack drawing: M5d part 4a.

#### How it is built

The owner chose **approach B**: a device type on the two kinds that already work (switch and panel) rather than new kinds, so ports, patching, faces, traces and the Inventory keep working and only what is new is built. Dropped: **A**, new kinds (cleanest data, but every place that knows "switch" learns five kinds, the biggest and slowest); **C**, labels only (no several networks, no half units). One migration, append-only; existing equipment and saved drafts read as switch or panel, full width. The details are in [the plan](plans/2026-12-08-active-devices.md).

## 3. M6 — Layout, undo and measured scale

- **Measure on real data** before go-live and agree budgets. Starting point (campus fixture, development machine; measurements, not budgets): see the campus timings in [status.md](status.md) (the tree's first draw and a selection to lit). Reduce what the first render draws.
- Scoped APIs: neighbourhood and route-object fetch, summaries and bundles, pagination of `GET /api/plans` (large drafts); bounded neighbourhoods; detailed-port virtualization. Revision-keyed graph caching only when measurements justify it.
- Persist workspace preferences (open node cards, the viewport, the selection) if wanted; separate layout undo and plan undo.
- Drag-to-rack on the map (dropped from M5) may return here.

**Acceptance:** reload restores layout and context without changing physical placement; summary counts map to real cables; search, selection and trace work on hundreds of equipment and tens of thousands of cables, including large HDFs; measured costs are recorded with agreed budgets.

## 4. M7 — Identity and governance

Authentication and permissions (who may create or rename networks, record plans as installed, make direct fixes), review/approval, an audit trail (direct fixes and recorded plans get a user), HTTPS with the login (see [infrastructure.md](infrastructure.md) §2.3). Approval never implies installation; conflicts stay explicit; commands are never rebased or retried automatically.

## 5. Production servers

The three-server cluster (k3s, CloudNativePG, Garage) is designed in [infrastructure.md](infrastructure.md). The owner builds it by hand with Claude as helper (see [way-of-work.md](way-of-work.md)). Until then the single test server runs [infra/compose](../infra/compose/README.md) and holds real data.

## Backlog (small, not scheduled)

- Editing cable, site, node and rack details in the UI (the direct-fix API already supports them).
- Bulk port rename; renaming a port in a plan.
- A **stack** mark on a cable between two AGGs, set by the user, so the hierarchy can draw stacks (D39: the data alone cannot tell a stack from a peer link).
- The design review of 2026-11-25's own backlog (Find anything, the address bar, Inventory at campus size, cable labels while patching, never lose typing, the keyboard items, the Trace page's small fixes) moved into M5d (2026-12-06).
- A spreadsheet import, through the same draft and record path, only if the real network turns out much larger than a few thousand cables (decided 2026-10-10: entry by hand with the bulk tools).

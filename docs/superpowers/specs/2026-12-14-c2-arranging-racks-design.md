# C2, arranging racks — design (short)

Date: 2026-12-14. Roadmap M5d part 5 (C2); the owner's answers of 2026-12-02 (roadmap C2) and 2026-12-14 (build it now, in today's look; 4c restyles it with everything else).

## Intent

A node's racks stand in rows in a real room. The node screen should show them the way they stand, so the screen matches the room: the owner arranges them once and everyone sees the same arrangement.

## What the owner decided (2026-12-02, roadmap C2)

- A node holds its racks in **rows of at most 5 places**; gaps stay (a grid of places, not an order, not free placement).
- A rack is **dragged by its name bar** (a block inside still drags its equipment, in a plan); a drop on an **empty place** moves it there, on **another rack swaps** them; **arrow keys** do the same; an **empty row at the bottom** takes drops (so the grid can grow).
- The places are **saved at drop** for everyone, **outside any plan** (a drawing, not a move to another node; last write wins, no revision), like the site screen's node positions.
- Racks with **no place** fill the first free places **in name order**. Racks that exist **only in a draft** are dashed and not draggable.
- The rack level's strip of the node's racks (4a, D61) shows **the rack's own row** of the room, in its real order, in the same place.
- The drop shows **the whole footprint and where it fits**; the Copy rack layout popover follows scroll and resize (roadmap M5d part 5).

## Approach

One way fits the decisions: a stored place per rack per node, read with the snapshot and saved by one request, exactly as the site screen stores node positions today. The node screen draws a grid from it. (An order-only list or free x/y were the alternatives the owner turned down on 2026-12-02.)

## The design

- **Data:** a new migration (number after M7's `015` on `m7-identity`, so `016`; the plan checks the runner applies by name and tolerates M7's 015 arriving later) with one row per placed rack: node, rack, row, column. Not topology, not in plans; deleting a rack removes its place.
- **API:** the snapshot (or the node's layout read the site screen uses) carries the places; one `PUT` saves a node's whole arrangement at drop (last write wins), refusing a place outside the grid or two racks in one place; openapi and `types.ts` updated.
- **Screen:** the node level shows its rack previews in the grid (5 per row, gaps drawn as empty places, an empty row at the bottom while dragging); drag by the name bar with a footprint where it lands; keyboard: focus a rack's name bar, arrows move it a place (onto a rack swaps), with a polite announcement; the rack level's strip shows that rack's row. Today's look (tokens only); 4c restyles it.
- **Demo first (D30):** a short clickable demo of the node screen (a node with 7 racks: drag, swap, keyboard, an empty row, a draft-only rack) for the owner to approve before the build.
- **Tests:** Go (migration, read, save, refusals, deleting a rack), Vitest (the grid model: fill by name, move, swap, keyboard moves, rows of 5), Playwright (drag to an empty place, swap, keyboard move, kept after reload, draft-only rack not draggable).

## Left to the builder

The exact table and endpoint names, where the grid model lives, the announcement words (proposed, marked), the demo's data.

## Amended 2026-12-14 (owner, from the demo, approved)

The demo `docs/history/demos/arranging-racks-demo.html` is approved and replaces "saved at drop":
- Racks never move outside **arrange mode**. A quiet **Arrange racks** button in the node's heading (ghost: icon and muted text, a border only on hover or focus) enters it; from M7 only people who can plan see it.
- In arrange mode: a calm bar ("Arranging racks · drag a rack, or use the arrow keys", "N racks moved", **Cancel** and **Done**), grips on the name bars, dotted empty places, a **New row** at the bottom; the rest of the page dimmed and inert; Esc = Cancel.
- Smooth: the dragged rack lifts and follows the pointer, the others slide into a live preview (about 180 ms ease-out); swaps, keys, the drop and Cancel slide; none of it with reduced motion.
- **Nothing saves while arranging; Done saves the whole arrangement once** ("Saved · racks arranged"); Cancel restores; Back with unsaved moves asks "Discard the new arrangement?" (Keep arranging / Discard).

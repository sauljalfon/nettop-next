# M5d part 4c, step 1: the UI research — design

Date: 2026-12-14. Owner: approved approach 1 in conversation. Decision: D65 (roadmap M5d, 4c).

## Intent

The owner does not like the UI "100 percent": the whole app looks plain and is not pleasant to work in, and using it on real data keeps showing problems like the patching page in the owner's photo (2026-12-14): two small faceplates at the top of a mostly empty grey screen, dark grey port tiles on grey with faint labels, a selected port that is hard to see, the One at a time / Range switch and the "Next:" line squeezed into the bottom corner, long Hebrew names repeated in every header.

The owner wants one complete, honest picture of how the app looks today, screen by screen, and concrete proposals for how it should look, taken from good tools of the same kind. The owner says they have no design taste of their own and **leaves the choice of look and inspirations to Fable**; they judge the result in the demo.

This document covers the research only. The clickable demo, the plan and the build follow it (D65), each with the owner's approval.

## Goals

- **Screenshots of every screen and state** of the app as it is on `main` today (with 4a and 4b), in both themes, at 1536×864 and 1280×720, on two kinds of data: the large campus data, and data shaped like the owner's (long Hebrew names, many ports, deep places).
- **A research report by Fable** that reads those screenshots against the approved demo (direction C, `docs/history/demos/look-directions-demo.html`) and against comparable tools (NetBox, Sunbird dcTrack, Device42, patch-management tools, and well-made work tools in general), and proposes, screen by screen, a concrete before-and-after.
- The light theme's colours (the owner's wish since M5d.3) are part of the report.

## Non-goals

- No product code changes in this step. Proposals only.
- Not the first research's function and defects (`docs/research/reports/Frontend improvements by part.md`): this one is about look and feel. A defect found on the way is listed, not fixed.
- Not Hebrew / right-to-left (part 8) beyond how Hebrew names sit in today's left-to-right screens.

## Anti-goals

- A report of taste words without screenshots and concrete changes ("make it more modern").
- Copying another product's look, name or branding; inspiration is principles and patterns (density, hierarchy, contrast, how a faceplate or a list is drawn), shown in our own words and drawings.
- Proposals that break locked decisions without saying so: D40 (one left-to-right tree), D41 (one network on the canvas), D55 (direction C), D57 (the frame), D33/A2 (tokens only). A proposal that would change one names it and asks the owner.

## Constraints

- Browsers run only on the test machine: screenshots through `SHOTS=1 npm run test:e2e:remote -- <spec>`, run by the coordinator, never two e2e runs at once. Specs import from `e2e/fixtures.ts`; screenshot specs are skipped without `SHOTS`, like `look.screens.spec.ts` and `screens.screens.spec.ts`.
- The acceptance fixture is not changed. Data shaped like the owner's is fictional (no real names from the owner's network) and used only for the screenshots.
- No Docker or local Postgres on the Mac.

## Approaches

1. **Two steps: the coordinator photographs, Fable studies and proposes** (chosen by the owner). The screenshots are complete and on the right data because they are taken by specs on the test machine; Fable then has the whole picture plus web research. The owner reads the report before any demo, so the demo shows only agreed directions.
2. **Fable alone.** Same research, but Fable cannot run browsers here, so it works from old pictures and misses real-data problems like the patching photo.
3. **Straight to a demo.** Faster, but one direction with no written reasons; hard to judge and to plan from.

## The design

### Step A: the screenshots (built and run by the coordinator's implementer; the coordinator runs them)

- A screenshot-only spec, `frontend/e2e/inventory-of-screens.screens.spec.ts` (name the builder's), skipped without `SHOTS`, that visits **every screen and state**, saving `e2e-shots/4c/<area>-<state>-<theme>-<width>.png`:
  - The frame: header, rail, dock open and closed, status line, Settings, Find (empty, with results), the `?` shortcuts sheet.
  - Conceptual: the tree (default; a problem kind picked with ‹ ›; a node selected with its drawer; the Key open; dimming), List, another network.
  - Physical: sites, a site, a node, a rack (short and tall), equipment pages (switch, HDF with Pairs | Pigtails, panel, router, server, a half-unit pair), the patching page (one at a time and range, a port selected, the far-end picker), add box, move, duplicate.
  - Inventory: each list (Equipment, Ports and positions, Cables, Racks, Problems, Work list in a plan), pills and a value picker, rows ticked with the batch bar and a reason, saved views, group by.
  - Plans: Installed vs a plan (amber edge), Changes (folded, a find, a removal that cuts a way up), a stale draft with conflicts, Review, the recorded card, Delete draft.
  - Trace page; Device models; Manage networks; History.
  - Empty states (an empty install), an error state (a failed request), a long-running load if visible.
  - Both themes, 1536×864 and 1280×720.
- **Two data sets:** the acceptance fixture (as today) and data shaped like the owner's: long Hebrew site, node and rack names, a 48-port switch, a 96-position HDF, several racks per node, deep names. Proposal: build it in the spec through the API in the lane's own schema (a plan with commands, recorded), so no fixture file changes; the campus fixture is used too if the remote runner can start it (the builder checks `-fixture campus` on the test machine).
- The coordinator looks at every picture and hands the set to Fable as a folder plus an index (`e2e-shots/4c/INDEX.md`: one line per picture, what it shows).

### Step B: the research (Fable)

- Reads every screenshot, the approved demo, `docs/ui-spec.md` (the rules), `src/shared/theme.css` (the tokens) and the decisions that bind the look (D33, D40, D41, D55, D57, D61, D64).
- Researches comparable tools on the web (public docs, screenshots, design write-ups): NetBox, Sunbird dcTrack, Device42, patch-panel and cable-management tools, and two or three well-made work tools for general polish; takes principles, not copies.
- Writes `docs/research/reports/UI second look.md`:
  1. The whole app in one page: what makes it feel plain and hard to use, worst first.
  2. Principles to adopt (with the tool each came from and why it fits a network-documentation app).
  3. Screen by screen: the screenshot, what is wrong, the proposed change (a small annotated mockup or a precise description: sizes, colours as tokens, layout), and what it costs to build.
  4. The light theme's colours: a proposed palette as token values, with contrast numbers, and the dark theme's adjustments if any.
  5. What would need a locked decision reopened, named, with the owner's options.
  6. Priorities: what goes into the 4c demo, what waits for later parts.
- The owner reads the report and says what to take; then Fable builds the clickable demo (next step, its own approval).

### Settled before planning (the coordinator's calls, from the builder check)

- **States that need data** (a stale draft with conflicts, the recorded card, a removal that cuts a way up) are built in the spec with the existing e2e helpers (`freeUnit`, `staleDraft`, `plan-api.ts` commands and record), as the 4b specs do. A state that cannot be produced reliably is dropped and listed as missing in the index.
- **A failed request** is made with Playwright's `page.route` (no product code, no test hook in the server).
- **How many pictures:** every state on the acceptance data in both themes at 1536×864, and at 1280×720 in both themes; the Hebrew-shaped data only for the telling screens (the tree, Physical's node, rack and equipment pages, patching, the Inventory's Equipment and Ports lists, Changes) in both themes at both sizes. Specs are split by area so the remote lanes share them.
- **Getting the pictures to the Mac:** the remote runner already copies `e2e-shots/` back (as for 4b's pictures); nothing to add. The pictures stay untracked; the report links the ones it shows by copying them into `docs/research/reports/ui-second-look/`.
- **The Hebrew-shaped data** is a throwaway plan built and recorded in the lane's own schema by the spec; no new fixture now. If the demo or the build later needs it again, a fixture is proposed then.
- **The index** is written by the specs (one line per saved picture: file, screen, state, data, theme, size) into `e2e-shots/4c/INDEX.md`; the coordinator adds a note to any picture that shows a problem worth Fable's attention.

## Left to the builder

- The exact list of states (the list above is the floor), file names, how the Hebrew-shaped data is built, and whether the campus fixture can run on the test machine.
- How many screenshots go into the report itself (all are in the folder; the report shows the telling ones).

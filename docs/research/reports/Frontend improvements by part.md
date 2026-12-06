# Fix the spec defects, then sharpen every part

The Net-Top Next frontend is in good shape underneath: the domain work sits in pure, tested modules (105 Vitest files, 1,453 tests, all green in 14 s), the tree and Physical follow their decisions, and the heavy PDF and image libraries already load only on export. The research still found about **two dozen places where the app breaks its own rules** (ui-spec, CLAUDE.md, the locked decisions) and more than 200 smaller improvements across eight parts. The worst defects are concrete and cheap: **a draft that holds only detail edits cannot be recorded and is undercounted in Delete draft**; **Escape or × in the patching screen silently throws away previewed range pairs** that Done protects; **Edit port details offers Connector and Speed as closed lists although D23 says free text**; **port-level fixes (including every Set model) never appear in any History**; **the All routes export carries one route's header and file name**; **a failed background refetch unmounts the whole workspace**; and **since D52 moved the dock left, keyboard focus still reaches the dock last**. Almost all of these are under a day each. After them, the best value comes from making the tree, the faces and the tables readable and reachable at campus size (contrast of selected states, plan mode in dark, problem counts, cable labels instead of IDs, rack fullness), and from three engineering moves: lazy-loading the views, splitting `App.tsx`, and narrowing what a direct fix refetches. A short list of ideas would reopen a locked decision (D18, D19, D21, D28, D37, D38, D43, D45/46, D49, D50, D51, D52) and is collected at the end of the summary for your call. Nothing here was run in a browser or with a screen reader: all findings come from reading the code, the library source, the build output and published guidance, and the notes say where a finding is a hypothesis.

**How to read this report.** Paths are under `frontend/src/` (feature code under `features/`), with line numbers as read on branch `networks-c1` on 2026-12-06. Effort: **S** up to about half a day, **M** one to three days, **L** more. Impact: **H** high, **M** medium, **L** low. "Already in the review" means the item was proposed in `docs/history/design-review-2026-11-25.md` (DR), `ui-research-2026-11-25.md` (UR) or `look-details-research-2026-11-26.md` (LD) and is still open in the code. "Needs the owner (Dxx)" means the change would reopen or amend that decision, or adds tooling or data that is your call. Item IDs (Frame-F3, Map-1, Plan-22 …) match the part sections below.

## The prioritised summary: 24 defects first, then the best value per day

### Priority 1: defects against the app's own spec

These break a rule the project already wrote down (ui-spec, CLAUDE.md, a decision) or produce wrong output. None needs a new decision; each restores what was approved.

| ID | Defect | Rule it breaks | Effort | Impact |
|---|---|---|---|---|
| Plan-1 | A draft with only detail edits shows "No changes yet", **Record is disabled**, and the rail badge and Delete draft's "Its N changes are lost" undercount (`planning/changeCount.ts:9-28` skips `plan.details`; `summary.ts:6-13` has no Details group; `ChangesDrawer.tsx:126-132`) | ui-spec §1 "a summary says what it counts" | S–M | H |
| Plan-22 | **Escape and × close the patching screen without asking**, losing previewed pairs; only Done asks (`patching/PatchingScreen.tsx:289-293`, `437-444` vs `751-766`) | ui-spec §7 "Done asks before pairs that are only a preview are lost" | S | M–H |
| Model-2 | Edit port details offers **Connector and Speed as closed selects** (`details/model.ts:59-77, 115-122`), while the model editor uses free text with suggestions | D23 "connector and speed are free text with suggestions" | S | H |
| Model-1 | **Port fixes are never shown anywhere** (`details/HistoryTab.tsx:16-28` reads equipment only), yet Set model writes up to ~96 port fixes and its dialog says each change goes "to the History of the switch" (`models/SetModelDialog.tsx:250-254`) | D17 (every fix goes to the change log, which is only useful if readable); the dialog's own words | M | H |
| Model-3 | The Switch models page **discards a half-edited model** when you pick another, press + New model or Back (`models/ModelsPage.tsx:60-68, 164-166`) | backlog "Never lose typing" | S | H |
| Trace-1 | **All routes export names one route** in its header and file name and has no walk (`trace/TracePage.tsx:140-168, 515-529`) | an export must say what it shows | S–M | H |
| Frame-F3 | **A failed refetch replaces the workspace** with "Cannot load the workspace" even though data is present (`app/App.tsx:322-325, 435-442`), losing selection, viewport and place | ui-spec §1 "Stable: … never remounts" | S | H |
| Frame-F1 | **Dock focus order**: the dock is last in the DOM, so Tab goes rail → whole page → dock (`app/App.tsx:352-525`, grid in `app/styles.css:14-33`) | WCAG 2.4.3; D52 moved the dock visually only | S | H |
| Frame-F2 | Opening or closing the dock **never moves or returns focus**; focus falls to `<body>` (`features/frame/DockView.tsx:127-157`) | ui-spec §1 "focus returns to the button that opened it" | S | H |
| Map-1 | **Every tree line is a Tab stop** announced as "Edge from line:… to …" (React Flow 12.12 defaults `edgesFocusable: true`; `map/HierarchyCanvas.tsx:496-520`) | CLAUDE.md "map lines are drawing aids" | S | H |
| Map-3 | The **Fit button ignores the tree's fit rules** (stock `<Controls>` at `HierarchyCanvas.tsx:527`, `minZoom 0.1` at `:517`, while auto-fit uses width at 0.6–1, `hierarchyFit.ts:9`) | D40 fit rules | S | M |
| Map-15 | Marks read "chained", "other network" on cards (`map/hierarchyDetails.ts:12-16`) but "Chained only", "Only another network" in the Node tab and ui-spec §3 | ui-spec §1 truthful, one wording | S | M |
| Map-16 | The key does not explain ⚠ N, "no uplink", "chained only", "cut off", teal or dimmed (`map/HierarchyPanel.tsx:90-112`) | ui-spec §1 "a colour never replaces a label" | S | M |
| Plan-18 | The **delete preview lowercases interface names**: "Gi1/0/49" becomes "gi1/0/49" in a destructive confirm (`planning/deletePreview.ts:75-79`) | names are shown as stored | S | M |
| Plan-4 | Review does not re-check when Installed moves during review; it keeps saying "No problems found" until Record fails with 409 (`planning/ReviewStep.tsx:64`) | D19/D20 check must pass | S | M |
| Plan-10 | Installed's New draft form has no Escape or focus return and no `maxLength` (`planning/InstalledChanges.tsx:97-132`), unlike DraftPicker's | ui-spec §1 Escape rule | S | L |
| INV-04 | **Clicking a list in the menu wipes that list's filters, sort and selection** (`inventory/inventorySession.ts:137-150`), contrary to the session's own comment (`:24-28`) | the session's documented behaviour | S | H |
| INV-13 | Numeric sort treats blanks as **zero**, mixing rack items into "Ports free" (`inventory/query.ts:89-96`) | sort correctness | S | M |
| INV-26 | A Problems row says "Fill it in with Edit details", but **no Edit details exists on that row** or on the inspector (`inventory/problems.ts:117-120`, `model.ts:189-196, 310`) | the screen promises an action it lacks | S (reword) / M (Fix… links) | H |
| INV-19 | The Labels pane says "for both ends" but **prints one label per cable** (`inventory/LabelsPane.tsx:181-185`, `labels.ts:46-71`) | the pane's own words | S | H |
| INV-24 | **CSV formula injection**: cells starting with `= + - @` go into Excel live (`inventory/csv.ts:4-5`) ([OWASP, CSV Injection](https://community.owasp.org/attacks/CSV_Injection)) | security | S | M |
| Names | **Names joined into one string for display**, against CLAUDE.md: toasts (`app/App.tsx:209-213, 242`; `planning/StaleCard.tsx:34`; `planning/changes.ts:82-90`), Physical's scope note and face meta (`physical/explorerModel.ts:34-42`, `equipmentModel.ts:79-110`), recorded-plan lines (`planning/InstalledChanges.tsx:139-141`), delete confirms (`planning/deletePreview.ts:172-183, 199`), patching (`patching/PatchingScreen.tsx:599-602, 720`; `ConnectPopover.tsx:98-99`), details titles (`details/PortDetails.tsx:47, 65`; `EquipmentDetails.tsx:52-56`), and exports (`map/exportRoute.ts:51-67, 141-160`) | CLAUDE.md "Never join names into one string for display" ([W3C, inline bidi markup](https://www.w3.org/International/articles/inline-bidi-markup/)) | S each, M in all | M (H for Hebrew data) |
| Trace-17 | "1 ports" (`trace/TracePage.tsx:691, 697, 703`) | wording | S | L |
| Phys-26 | The route name is **recovered by regex from a display string** (`physical/PhysicalExplorer.tsx:590-591, 626-627`), so a device named "Route …" loses its first word | correctness | S | L |

Three smaller leftovers belong here too: dead CSS from the removed Trace tab (`features/frame/frame.css:134-214`, Frame-F15), the stale "marked purple" comment and the always-listed "on the selected route" legend on faces (`physical/FaceView.tsx:95, 550-552`, Phys-23), and the unused `canFindFromDevice` import (`app/App.tsx:78`, Eng-3). Two possible defects need one check before fixing: whether exports draw in fallback fonts because `skipFonts: true` predates the Plex fonts (Eng-6), and whether the uplink cache keyed by revision can show an old name after a direct fix (Eng-4).

### Priority 2: the highest impact for the effort

These are not spec breaches, but each gives a lot for a small cost. Ordered roughly by value per day.

| ID | Improvement | Effort | Impact | Mark |
|---|---|---|---|---|
| Frame-T1 | Selected segment (View, Installed/Plan, Light/Dark, Front/Rear) is told apart by a **1.04:1 fill and a 1.40:1 hairline**: give it a ≥3:1 cue and add the pair to `contrast.test.ts` | S | H | new |
| Frame-T2 | **Plan band is 1.05:1 in dark** (`shared/theme.css:150-151`): add a 2px amber header edge in a plan | S | H | new |
| Map-6 | Dimmed cards use `opacity: 0.35`, which drops text contrast (`map/map.css:388-393`) | S | H | already in the review (DR §3.1) |
| Map-14 | Bare numbers on node cards explained only in `title` (`map/HierarchyNodeCard.tsx:20-36`) | S | H | already in the review (DR §3.3) |
| Plan-2 | **Show a stale draft's conflicts as soon as it opens** (the read-only check already exists) | S | H | new |
| Plan-3 | Put **Update draft** and **Drop** inside the review step's notices | S | M | new |
| Trace-2 | The walk table names cables by **ID, not label**, and its rows cannot open the cable card (`trace/TracePage.tsx:743-763`) | S | H | new |
| Phys-2 | Rack heading says **how full the rack is** ("18U used · 24U free · largest 9U") | S | H | new |
| Map-5 | **Problems counted by kind** with ‹ › stepping | S–M | H | partly in DR §3.4 |
| Frame-F4, F7 | A quiet **refresh indicator** and a **page title** that says where you are | S | M | new |
| Trace-5 | **Hebrew-safe exports** (file names, PDF text, canvas direction) | S–M | M–H | new |
| Trace-6 | **"On 2 of 3" sharing marks**, including a shared end AGG | S | M–H | tag in UR §9; counting new |
| Plan-33 | One **actionable "Installed is read-only" hint** with Open draft / New draft buttons, replacing six wordings | S–M | M | new |
| Plan-6 | **Fold long drafts** and add a find box in Changes | S–M | M (H at campus) | new |
| Eng-4 | **Narrow what a direct fix refetches** (today the whole 7.7 MB topology) and centralise query keys | S–M | M | new |
| Eng-5 | Make the **flaky TP-08** test deterministic | S | M | new |
| INV-05 | **Value counts in pill pickers**, faceted by the other filters | M | H | new |
| INV-01 | Saved views: **Update / Save as / changed mark**, no silent overwrite | M | H | new |
| Plan-20 | Delete confirm says **who loses their only way up**, and caps the circuit list | M | H | new |
| Phys-1 | **Drag shows the full footprint and the fit** before the drop | M | H | new (C2+) |
| Eng-1 | **Lazy-load the views** behind an Error Boundary (main chunk 854 kB) | M | M–H | new |
| Eng-3 | **Split `App.tsx`** (1,413 lines) by pure moves | M | H | new |
| Map-2, Map-4 | **A text outline of the tree** and **semantic zoom** at campus size | M each | H | new; demo first (D30) |

### Priority 3: items that need your decision

| ID | Idea | Decision touched | Effort | Impact |
|---|---|---|---|---|
| Frame-F8 | Dock head shows only the panel title plus contextual tabs; the rail is the tab switcher | D43/D52 | M | M |
| Frame-F12 | A slim status line for workspace state; theme choice in a menu rather than the header | D43; D52 | M | M |
| Frame-2 | An "Auto" (follow the system) theme choice | D52 "Light \| Dark" | S | L |
| Map-13 | Hover preview of a card's way up (a second "light" state) | D40 one selection | M | L–M |
| Map-25 | "Depends on it: N (M cut off)" on the inspector card | D49 short card | S | M |
| Map-26 | Status and IP on the inspector card | D49 (already in DR §6.5) | S | M |
| Trace-3 | A vertical printable route sheet on A4/Letter (screen unchanged; on screen too only if you choose) | D45/D46 | M–L | H |
| Trace-11 | Cable type, colour and length in the data | scope (backend) | L | M |
| Trace-12 | Compare installed vs proposed route in a plan | D18–D22 family | L | M–H |
| Phys-4 | A rear view of the rack, which needs mounting face and depth on equipment | D50/D33 + data | L | M |
| Phys (grid) | 24px face floor; a Compact \| Large face toggle | D50 (DR §4.3) | S–M | M |
| Phys (reserve) | Rack unit reservations | new data | M–L | M |
| INV-18 | Pills read "Site: Main Campus" instead of "Site == all" | D37 (UR §10) | S | L |
| INV-19/20 | Labels for each end; a label-printer CSV beside the PDF | D38 (amends, does not reopen) | S | H |
| INV-23 | Vector label PDF with an embedded Hebrew font | D38 | M–L | L–M |
| INV-30 | Work list order: disconnects before connects | D38 approved order | S | M |
| Plan-17 | One verb ("Undo") for `remove_change`, replacing Drop | D19 | S | L–M |
| Plan-21 | One-click Disconnect with Undo for a cable that cuts no circuit | D18 | S | M |
| Plan-24 | "Undo this range (48)" in one action | D21 | M | M |
| Plan-31 | A "Find equipment…" search in the far-end picker | D28 "never one long list" | M | M–H |
| Plan (revert) | A "revert plan" that drafts the inverse of a recorded plan | D20, locked 10 | L | M |
| Model-7 | Import models from the CC0 NetBox device-type library | D51 "made entirely in the app" | L | M |
| Model-22 | Set model may overwrite values left as typed (opt-in) | D51 fills only empty | S | M |
| Model (fields) | Part number, full depth on models; "make a model from this switch" | D51 field list and scope | S–M | L–M |
| Eng-2, 8, 11 | ESLint with react-hooks; React Compiler; a component-test layer | new dev dependencies, way-of-work | S–M each | H / M / M |

## The frame and the look: the dock moved left, the focus did not

The frame's layout is sound, and the first-paint theme script in `index.html:8-26` already avoids the dark-mode flicker NetBox shipped and later fixed ([netbox#15340](https://github.com/netbox-community/netbox/issues/15340)). The weak points come from the D52 move and from tokens that pass their own tests but not their real uses. WCAG asks that focus order "preserves meaning and operability" ([W3C, Understanding 2.4.3](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html)) and that state cues have **3:1 against adjacent colours** ([W3C, Understanding 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)). The contrast checks in `shared/contrast.test.ts` cover more than 40 token pairs, all passing, but miss the pairs the UI actually relies on: the **selected segment is 1.04:1 fill and 1.40:1 hairline** in light, and the **plan band is 1.05:1 against the surface in dark**, so the mode signal D43 promised nearly vanishes. Using APCA as a readability guide (not the conformance bar), dark muted text measures about **Lc 63** where APCA asks Lc 75 for body columns ([APCA in a Nutshell](https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell)). There is no `forced-colors` support at all, and box-shadows, which carry the selected segment and field focus, are dropped there ([MDN, forced-colors](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors)). Status messages are thin: one toast in route teal for 5 s, plain "Loading…" text, and no sign of background work, while Carbon notes a 5 s toast must have its information findable elsewhere ([Carbon, Notification](https://carbondesignsystem.com/components/notification/usage/)).

| ID | Today (evidence) | Change | Effort | Impact | Mark |
|---|---|---|---|---|---|
| F1 | Dock last in DOM (`app/App.tsx:352-525`; grid `app/styles.css:14-33`) | Render `<Dock>` between rail and page | S | H | new (defect) |
| F2 | No focus on open/close (`frame/DockView.tsx:127-157`) | Focus the dock `h2` (`tabIndex=-1`) on open; return to the owning rail button on close | S | H | new (defect) |
| F3 | Error card replaces workspace when `error` set even with data (`App.tsx:322-325, 435-442`; `retry: 1` in `main.tsx:11`) | Full card only with no data; otherwise a persistent banner "Could not refresh · Retry" | S | H | new (defect) |
| F4 | `isFetching` unused; "Loading infrastructure…" has no `role="status"` (`App.tsx:447`; `physical/SiteCanvas.tsx:326`, `details/HistoryTab.tsx:31`, `models/ModelsPage.tsx:77`) | 2px header bar after ~400 ms via `useIsFetching()`, `aria-busy` on `main`, `role="status"` on first load ([NN/g, response times](https://www.nngroup.com/articles/response-times-3-important-limits/)) | S | M | new |
| F5 | Toast in route teal (`app/styles.css:505-506`), `--t-xs`, 5 s, region mounted only with a message (`App.tsx:212, 518-522`) | `--success` colours and a check icon; corner placement; keep last ~10 messages; always-mounted region, hover to keep, Undo | S | M | partly already in the review (DR §2.5); colour, placement, log new |
| F6 | `notify(message: string)` joins names (`App.tsx:209-213, 242`) | `notify` takes `TextPiece[]`; drop "· revision N" | S | M | new (defect) |
| F7 | Title never changes (`index.html:7`) | "EDGE-17 · Physical · Plan "Floor 2" — Net-Top", with DEV/TEST prefix ([W3C, 2.4.2](https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html)) | S | M | new |
| F8 | Six dock tabs overflow 380px with a hidden scrollbar and fade only (`frame/dock.ts:89-99`, `frame.css:29-72`); no hover style | Chevrons at the faded edges, tighter padding, hover style; bigger option: title-only head | S / M | M | chevrons new; title-only needs the owner (D43/D52) |
| F9 | Dock tabs lack arrows, roving tabindex, `aria-controls`, `tabpanel` (`DockView.tsx:161-198`) | APG tabs; the `tabpanel` follows whichever body slot is visible | S | M | already in the review (DR §2.4) |
| F10 | Rail: names "Open inspector" clash with `aria-expanded` (`App.tsx:397-399`); Add is `disabled` so its reason never reaches keyboard users (`:404-406`); dark active square is the brightest object (`theme.css:112`); icons 18px stroke 2 | Names = tab names; `aria-disabled` or hide Add in Installed; pale active square + ink bar; 20px stroke 1.5 | S | M | captions/active state already in the review (DR §2.3, UR §2, LD §5.5); names and disabled new |
| F11 | Plan button shows full plan name with no truncation (`App.tsx:381-387`); "Plan: New draft" creates nothing (`:386, 449-452`); network chooser's `aria-label` overrides its visible label (`map/MapControls.tsx:62-66`) | `.name-cut` at ~22ch; "Plan" plus a New draft button in the empty message; remove the `aria-label` ([W3C, 2.5.3](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html)) | S | M | 32px controls already in the review (UR §2); rest new |
| F12 | No global search, no status area, theme permanently in header | Ctrl+K search; a slim status line; theme in a menu | M | M | search already in the review (DR §2.2); status line needs the owner (D43); theme placement needs the owner (D52) |
| F13 | `<main>` only inside Workspace (`App.tsx:997`); Conceptual has no `h1` | Move `main` up; visually hidden `h1` | S | L–M | new |
| F14 | No skip link, `?` sheet, Ctrl+K | Add | S/M | M | already in the review (DR §12.1, §12.2, §2.2) |
| F15 | Dead Trace-tab CSS (`frame/frame.css:134-214`) | Delete | S | L | new |
| T1 | Selected segment 1.04:1 / 1.40:1 (`theme.css:418-424`, `styles.css:111-117`) | Ink fill or a 2px ink bar; add the pair to `CHECKS` | S | H | new |
| T2 | Plan band 1.05:1 in dark (`theme.css:150-151`) | 2px `--highlight-edge` header border in a plan (3.0:1 light, 8.8:1 dark); Plan segment amber | S | H | new |
| T3 | Dark `--text-muted` ≈ Lc 63 | Lift dark g11 toward `#c4cdd6`, g10 toward `#a9b3bd` | S | M | new |
| T4 | Dark `--border` 1.61:1, APCA "invisible" | Dark g6 toward `#414d59` | S | L–M | new |
| T5 | Contrast test checks tokens, not usages; `--text-faint` unused and 4.06–4.40:1 off-card in light | Add the real pairs and an optional APCA check; remove or darken `--text-faint` | S | M | new |
| T6 | No `forced-colors` block | One block: `Highlight` outlines and borders, `CanvasText` hairlines | S | M | new |
| T7 | Opacity states remain (`theme.css:570-572`; `physical.css:399, 464, 1487`; `paths.css:38`; `pathBar.css:427`; `map.css:392`; `inventory.css:71`) | Colours, not opacity | S | L–M | already in the review (DR §11.4, LD §5.4) |
| T8 | Global `button:hover { filter: brightness(0.98) }` (`app/styles.css:11-13`) | Remove; tokens carry hover | S | L | new |
| T9 | Purple `theme-color` (`index.html:6`), no favicon, "net top" vs "Net-Top · Network Studio" | Theme-aware metas, a favicon (env-tinted), one product name | S | L | new |
| T10 | Dark grey scale not monotonic (`theme.css:99-101`); four control heights in one header | Document; 32px in header, 28px only in dense rows | S | L | new |
| S1 | `Name` sets `title` on every name (`shared/ui/Name.tsx:15`) | Title only when cut | S | M | new |
| S2 | `Field` does not wire hint/error to the control (`shared/ui/Field.tsx:20-31`) | Pass `describedBy` and `invalid` ([W3C, 3.3.1](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html)) | S | M | new |
| S3 | Breadcrumb `aria-label="Breadcrumbs"`, no list, Back inside `nav`, ~16px crumb targets (`shared/ui/PageHead.tsx:32-66`; `theme.css:589-621`) | APG breadcrumb ([APG](https://www.w3.org/WAI/ARIA/apg/patterns/breadcrumb/)), 24px min height | S | L | new |
| S4 | Reduced motion stops CSS only; JS pans ignore it | One `prefersReducedMotion()` helper | S | L–M | already in the review (LD §5.10) |
| S5 | One panel, three names (rail "Open explorer", tab "Explore", title "Explore infrastructure"); Inspector subtitle says "the map" everywhere (`dock.ts:101-131`); "→" vs "›"; full-stop inconsistency (`App.tsx:289, 302-306`) | One noun per panel; empty-state wording; one separator; one punctuation rule | S | L | new |
| S6 | Hebrew names read with an English voice (`<html lang="en">`) | `lang="he"` from `nameDir` | S | L | new |
| S8 | `textarea` and `[type=search]` styled per feature | Into the shared field rule | S | L | new |
| Theme sync | A second tab keeps the old theme (`frame/ThemeSwitch.tsx:17-25`) | `storage` listener in `themeMode.ts` | S | L | new |
| Share link | Plan in URL only (`App.tsx:196-202`) | "Copy link" in PageHead, after DR §2.1 lands ([NetBox Branching](https://netboxlabs.com/docs/extensions/branching/)) | S | M | depends on DR §2.1 |

Contrast numbers were computed with the WCAG 2 formula `contrast.ts` uses and with APCA 0.0.98G in a local script, not in the official calculator. Overflow at 1280px (F8, F11) is estimated from CSS, not measured.

## The tree, the inspector and Manage networks: sound logic, weak at scale and by keyboard

The tree's logic holds: it is built from cables and roles only, lights and dims on selection, and names what would be cut off. Its gaps are **scale and access**. React Flow makes nodes and edges keyboard-focusable by default ([React Flow, Accessibility](https://reactflow.dev/learn/advanced-use/accessibility)); the app turns nodes off but not edges, so a keyboard user tabs through 58+ lines on the campus Network A and hears internal IDs. At campus size the whole tree is about **1,750 px tall and 784 px wide** (`map/hierarchyLayout.ts:7-28`), so React Flow's own fit gives zoom ≈0.45 and **13 px text draws at about 6 px**. Research on tree drawing says crossings matter most, especially on the path a reader follows ([Purchase 1997](https://link.springer.com/doi/10.1007/3-540-63938-1_67); [Huang, Eades & Hong](https://arxiv.org/pdf/0810.4431)), which the left-to-right tree already avoids; the weak points are readability when zoomed out and height. Semantic-zoom work asks that every level label its nodes without overlap and keep something readable at every zoom ([De Luca et al.](https://arxiv.org/pdf/1906.05996); [Top-Down Drawings of Compound Graphs](https://arxiv.org/pdf/2312.07319)), and W3C asks complex diagrams for a structured text alternative beside them ([W3C WAI, Complex images](https://www.w3.org/WAI/tutorials/images/complex/)). Comparable tools surface problems as filterable status counts that fade the rest ([Meraki Enhanced Topology](https://documentation.meraki.com/MS/Monitoring_and_Reporting/Enhanced_Topology), from a search summary; the page now 404s) and group downstream devices under their parent ([LibreNMS community](https://community.librenms.org/t/device-dependencies-router-1-is-down-which-is-affecting-3-child-devices/8467)). Net-Top is ahead on the data itself: its dependents come from real cables and passives, not hand-entered parents, which is worth keeping as the selling point while borrowing the presentation.

| ID | Today (evidence) | Change | Effort | Impact | Mark |
|---|---|---|---|---|---|
| Map-1 | Edges focusable by default (`HierarchyCanvas.tsx:496-520`; `hierarchyFlow.ts:359-375`) | `edgesFocusable={false}` | S | H | new (defect) |
| Map-2 | Canvas is the only way through the tree; no `tree` role or arrows | "Tree \| List" switch; the list is an APG tree ([APG, Tree View](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/)) calling the same `select`, reusing `buildHierarchies` | M | H | new; does not reopen D40 |
| Map-3 | Stock Controls fit and `minZoom 0.1` (`HierarchyCanvas.tsx:517, 527`) | Route Controls' fit to `fitVisible()`; optional "Whole tree"; `minZoom` ≈0.3 (check the Controls prop in 12.12 first) | S | M | new (defect) |
| Map-4 | One card form at every zoom | Below ~0.7 hide badges, enlarge names, one ⚠ dot; below ~0.4 frames and BBs only with "N nodes" | M | H | new; respects D40 |
| Map-5 | Only problems is one checkbox (`HierarchyPanel.tsx:73-81`); counts exist per card (`hierarchy.ts:577-586`) | One toggle count per mark; ‹ › stepping in layout order | S–M | H | partly already in the review (DR §3.4) |
| Map-6 | `opacity: 0.35` dimming (`map.css:388-393`), lines 0.25 (`HierarchyCanvas.tsx:100`) | Dim borders, fills, lines; text stays `--text-muted` | S | H | already in the review (DR §3.1, UR §7) |
| Map-7 | Floating panel covers the canvas (`HierarchyPanel.tsx:68`) and forces `besidePanel` (`HierarchyCanvas.tsx:156-167`) | A column strip at the top | M | M | already in the review (UR §7) |
| Map-8 | Open-card rows 20px stacked (`hierarchyLayout.ts:24`) | `OPEN_ROW` 24 ([W3C, 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)) | S | M | new |
| Map-9 | "+N more" is dead text after 40 dependents / 30 cables (`HierarchyDrawer.tsx:473-474, 579-619`) | "Show all N" or "List in Inventory" | S | M | new |
| Map-10 | "Depends on it" is a flat list (`HierarchyDrawer.tsx:563-597`) | Group by node, cut off first, fold above 5 groups | M | M | new |
| Map-11 | Node tab cable rows are text (`HierarchyDrawer.tsx:604-616`) | Rows open the cable card; far name selects it | S | M | new |
| Map-12 | Selection is visual only; no `aria-live` in `features/map` | One polite region: "EDGE-17 selected: 2 uplinks, 3 depend on it, 1 would be cut off" | S | M | new |
| Map-13 | — | Hover outline of the way up | M | L–M | needs the owner (D40) |
| Map-14 | Card numbers explained in `title` only (`HierarchyNodeCard.tsx:20-36, 95, 139`) | Visible words | S | H | already in the review (DR §3.3) |
| Map-15 | Two wordings for marks (`hierarchyDetails.ts:12-16` vs `HierarchyDrawer.tsx:361-374`) | "chained only", "no uplink", "only another network" everywhere | S | M | new (defect) |
| Map-16 | Key misses ⚠ N, marks, cut off, teal, dimmed (`HierarchyPanel.tsx:90-112`) | Add those rows | S | M | new (defect) |
| Map-17 | Label "Only nodes with problems" also keeps AGG frames with no BB (`hierarchyLayout.ts:94-98`, `HierarchyPanel.tsx:79`) | "Only problems" | S | L | new |
| Map-18 | `.hcard-rest` still italic (`map.css:410-418`) | Drop italic | S | L | already in the review (DR §3.5) |
| Map-19 | Panel heading has no network colour (`HierarchyPanel.tsx:69-71`) | `NetworkBadge` | S | L | new |
| Map-20 | Edge `style` set but ignored (`hierarchyFlow.ts:369-373` vs `HierarchyCanvas.tsx:72-106`) | Delete the unused style | S | none visible | new |
| Map-21 | One long column of cards at x = 490 | Two columns when a frame has >8 closed cards | M | M | new; respects D40 |
| Map-22 | Inspector rebuilds all hierarchies (`inspector/Inspector.tsx:103`) | App passes one `hierarchies` (≈25 ms per build on campus) | S | L–M | new |
| Map-23 | Way up names are plain text (`inspector/model.ts:76-83`) | Each name opens that device | S | M | new |
| Map-24 | Way up hides the "chained only"/"only another network" mark (`inspector/model.ts:64-75`) | Append the mark chip | S | M | new |
| Map-25 | — | "Depends on it: N (M cut off)" on the card | S | M | needs the owner (D49) |
| Map-26 | — | Status and IP on the card | S | M | already in the review (DR §6.5), touches D49 |
| Map-27, 28 | No header row; count is not a link | Colour · Name · Switches header; count opens Inventory | S | M | already in the review (DR §10.1, §10.2) |
| Map-29 | Row counts "devices" (any non-passive, `networks/model.ts:8-15`), refusal counts "switches" | One unit: switches | S | M | new |
| Map-30 | — | Row action "Show on the tree", optional summary line and problem count | S–M | M | new |
| Map-31 | — | A find box above ~12 networks | S | L | new |
| Small | "Manage networks" in the empty tree is not a button (`HierarchyCanvas.tsx:473-480`); "No problems here" without "Show all" (`HierarchyPanel.tsx:81`); `summaryText` drops 0 BB but keeps 0 AGG (`:9-18`); close glyph "▴" unnamed (`HierarchyNodeCard.tsx:98`); peer link is a titled `span` (`FrameCard.tsx:37`); two count styles in one tab (`HierarchyDrawer.tsx:563, 602`); Controls labels via `ariaLabelConfig` | Fix each | S | L | new |

Two more ideas are cheap once measured: sorting frames by the BB set they reach would remove the few crossings left (verify on the campus fixture first), and folded frames should say "N nodes" in words, since most readers cannot read super-nodes or bundled edges ([De Luca et al.](https://arxiv.org/pdf/1906.05996)). Do not bring back several networks on one canvas (D41); LibreNMS users describe exactly that as a "crowded cloud" ([LibreNMS community](https://community.librenms.org/t/customising-the-device-dependency-map/15753)).

## The Trace page and paths: the screen is good, the paper is not

The biggest gaps are in what leaves the screen. A technician matches what is printed on the hardware: TIA-606 puts a label at **both ends** of every cable and ties each identifier to a record ([Brady, TIA-606-C](https://www.bradyid.com/resources/tia-606-c-cable-labeling-standards)). Yet the walk table, the main field document, shows **internal cable IDs**, and its rows cannot open the cable card that the drawing's lines already open. The export is a raster sized to the strip (one jsPDF page `[width, height]` px, `map/exportRoute.ts:230-235`), so a 10-hop route prints as a tiny strip; its searchable text layer **turns every non-ASCII character into "?"** and file names drop Hebrew entirely (`exportRoute.ts:51-67`). WCAG treats images of text as a last resort and asks for a nearby text alternative ([W3C, Understanding 1.4.9](https://www.w3.org/WAI/WCAG21/Understanding/images-of-text-no-exception.html); [W3C PDF7](https://www.w3.org/TR/2014/NOTE-WCAG20-TECHS-20140311/PDF7)). Comparable tools show the way: NetBox draws its trace **top to bottom**, links every node and cable, labels each device down to rack, face and U, and adds "Trace Completed / Total segments / Total length" and a Related Paths table ([NetBox `CableTraceSVG`](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/dcim/svg/cables.py); [NetBox cable_trace.html](https://raw.githubusercontent.com/netbox-community/netbox/main/netbox/templates/dcim/cable_trace.html)); netTerrain sells its Circuit Layout Record as a **one-page view** with the path on top and the hierarchy as text below ([Graphical Networks, CLR](https://graphicalnetworks.com/?p=18415)), which is exactly the Trace page's drawing plus walk on paper. Browser printing with `@page { size: A4 }` is now baseline ([MDN, @page size](https://developer.mozilla.org/en-US/docs/Web/CSS/@page/size)) and gives a text PDF with Unicode and right-to-left for free, which favours a print sheet over more jsPDF work.

| ID | Today (evidence) | Change | Effort | Impact | Mark |
|---|---|---|---|---|---|
| Trace-1 | All routes export uses `picked.route` for header and file name; no walk (`trace/TracePage.tsx:140-168, 515-529`) | "All routes from EDGE-17 · 3 routes", `routes-<switch>.pdf`, one walk per route | S–M | H | new (defect) |
| Trace-2 | Walk shows `cable <linkId>`, not a button (`TracePage.tsx:743-763`; `trace/model.ts:256`) | Label first (ID secondary when different), row opens the cable card | S | H | new |
| Trace-3 | One arbitrary-size PDF page; no print CSS in `trace.css` or `pathBar.css` | "Print sheet": plates top to bottom, walk below, A4/Letter, page breaks between node frames, header with start → end, network, Installed/plan, date, revision, "page n of m" | M–L | H | print-only is new; on screen needs the owner (D45/D46) |
| Trace-4 | Walk rasterised; text layer is the ASCII header only (`exportRoute.ts:236-250`) | Walk as real text; Copy as text; Download CSV of the walk | M | H | Copy as text already in the review (DR §5.1); CSV and text PDF new |
| Trace-5 | "?" for non-ASCII (`exportRoute.ts:51-57`); `[A-Za-z0-9]` file names (`:65-67`); canvas header has no `maxWidth` or direction (`:141-160`) | `\p{L}\p{N}` file names, Unicode font, per-piece `ctx.direction` from `nameDir`, `maxWidth` | S–M | M–H | new (defect against the names rule) |
| Trace-6 | `sharedEquipment` marks only equipment on every route and skips ends (`trace/model.ts:238-245`) | Count routes per equipment; amber "on 2 of 3" tag; include a shared end AGG | S | M–H | tag already in the review (UR §9); counting new |
| Trace-7 | Mismatches left out of All routes (`TracePage.tsx:363-364`) | A muted "Mismatches · another network" section after the routes | S–M | M | new; respects locked 7 |
| Trace-8 | No-route state says it twice, no next step (`TracePage.tsx:271-275, 531-538`) | One message from `result.starts` ("3 ports searched: 2 have no cable…") plus actions | S | M | visual pattern already in the review (UR §12) |
| Trace-9 | Ports that found nothing are a count only (`trace/model.ts:201-206`) | Expand to names, each opening the jack | S | M | new |
| Trace-10 | Cable card ends use raw `p?.label` (`paths/cableRows.ts:37`) while plates use `jackName`; ends are plain text (`paths/CableCard.tsx:108-119`) | Same jack names, rack via `PlacePath`, Open per end, Copy label | S | M | new |
| Trace-11 | `CableDetails` has label, status, notes only (`shared/types.ts:60-64`) | Type, colour, length ([NetBox, Cables](https://netboxlabs.com/docs/netbox/en/stable/models/dcim/cable/)) | L | M | needs the owner (scope) |
| Trace-12 | Proposed is dashed, but no "before" | "Compare with installed" from two server traces | L | M–H | needs the owner (planning flow, D18–D22) |
| Trace-13 | Route chip ignores a chosen mismatch (`trace/RouteChip.tsx:14` vs `TracePage.tsx:93`) | Mismatch choice into `traceSession`; "Route 1 of 3" | S | L–M | new |
| Trace-14 | Nothing shows while a trace re-runs (`TracePage.tsx:197-201`) | "Updating…" in the meta line | S | L–M | status region already in the review |
| Trace-15 | Path card's empty line ignores a selected free jack (`paths/PathBar.tsx:82-94`) | "Gi1/0/3 has no cable." plus Connect… in a plan | S | L–M | new |
| Trace-16 | "N cables · M places" vs "5 equipment", "3 racks in 3 nodes" vs "passives" (`PathBar.tsx:107-115`; `trace/page.ts:47-59`; `paths/sheet.ts:77-88`) | One vocabulary | S | L–M | new; wording is your choice |
| Trace-17 | "1 ports" (`TracePage.tsx:691, 697, 703`) | Use `plural` from `page.ts:36` | S | L | new (defect) |
| Trace-18 | Walk note prints `bridge` (`trace/model.ts:254`, `TracePage.tsx:792`) | start / passes through / end | S | L | new |
| Trace-19 | Every walk button is "Open" (`TracePage.tsx:794-802`) | "Open PANEL-A at 3 front" | S | M | new |
| Trace-20 | Cable buttons named by ID (`paths/PathPlates.tsx:94`) | Name by label | S | L–M | new |
| Trace-21 | Zoom by buttons and ⌘+wheel only (`trace/TraceCanvas.tsx:75-85, 129-166`) | + / − / 0 keys; Fit `aria-pressed`; drop the ⛶ glyph | S | L | new |
| Trace-22 | "PNG / PDF" | "Download PNG / Download PDF" or one menu | S | L | already in the review (DR §5.2, UR §9) |
| Trace-23 | Path card targets | 32px | S | L | already in the review (DR §5.4) |
| Trace-24 | Frames, cable weight, amber | Lighter frames, 2px cables, amber on shared only | S | L | already in the review (UR §9, LD) |
| Trace-25 | `uplinkLines` uses raw label (`paths/uplinks.ts:32`) | `facetLabel` | S | L | new |
| Trace-26 | Export header has date, not revision | Add installed revision | S | L–M | new |
| Trace-27 | Cables in the drawing carry network by colour only | Network name in text on printed cable rows | S | L | already in LD |
| Trace-28 | No link to a trace | `trace=<endpoint>` in the URL | S | M | already in the review (DR address bar) |
| Trace-34 | "Port to port" chip (`TracePage.tsx:858-860`) | Remove | S | L | already in the review (DR §5.3, backlog) |
| Error | "Refresh topology" offered for any trace error (`TracePage.tsx:203-213`) | Add "Try again" for server or network failures | S | L | new |

For **roadmap B** (trace by uplink and by rack), the notes add four things: generalise "on both" to "on k of N"; for Trace rack, start with a **text matrix** (switches × AGG/BB, port counts and shared passives) as NetBox pairs its picture with a Related Paths table; list single points of failure first ("HDF-02 carries 14 of 16 uplinks"); and head each uplink with its first cable's label. A later idea, borrowed from Sunbird's scan-to-trace ([Sunbird features](https://sunbirddcim.com/data-sheets/dctrack-features-benefits)), is a QR code on printed labels that opens `trace=<endpoint>`, once the URL item lands.

## The Physical explorer: show where a drop lands and how full a rack is

The explorer is in good shape: faces have a real keyboard model, names are isolated, free runs fold, and Front | Rear works. The largest remaining gains are in placing equipment and in what screen readers hear. Today a drag lights **only the single hovered slot**, and a misfit is learned after the drop (`physical/RackElevation.tsx:177-190`); NetBox positions a device by its lowest unit and treats full-depth devices as occupying both faces ([NetBox, Device types](https://netboxlabs.com/docs/netbox/models/dcim/devicetype/)), so the footprint, not the slot, is what matters. Face jacks already behave like an APG layout grid, with one tab stop and arrows, but lack the roles, a label and `aria-selected`, and blocked jacks use `disabled`, which removes their reason from keyboard reach ([WAI-ARIA APG, Grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)). Target size is the hard limit: WCAG 2.2 asks **24×24 CSS px** or spacing, or an equivalent control ([W3C, 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)); the fitted face floor of 18px with a 2px gap and the compact rack's **12px 1U blocks** fail it unless keyboard and ‹ › equivalents exist. Dragging also needs a single-pointer alternative ([W3C, 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)), which ui-spec §1 already promises. Other DCIM tools draw front and rear elevations ([Sunbird glossary](https://www.sunbirddcim.com/glossary/rack-elevation); [RackTables schema](https://metacpan.org/pod/RackTables::Schema::Result::RackSpace)) and keep unit reservations as rack data ([NetBox, Rack reservations](https://netboxlabs.com/docs/netbox/models/dcim/rackreservation/)); both need new data and your decision. Device images per model are worth **not** borrowing: faces drawn from data keep every jack clickable and the dark theme consistent.

| ID | Today (evidence) | Change | Effort | Impact | Mark |
|---|---|---|---|---|---|
| Phys-1 | One slot lights; `dropEffect = 'copy'` for moves too (`RackElevation.tsx:177-190`; `NodeLevel.tsx:63`; `physical.css:432-436`) | Keep the dragged item in `addSession` at dragstart; paint the full span, red-dashed "Needs 2U; U11 is taken" on misfit; `move` / `none` effects; "lands at U10–11" | M | H | new (C2+) |
| Phys-2 | "42U · front elevation" (`PhysicalExplorer.tsx:488-489`); node card header has no free figure (`NodeLevel.tsx:92-96`) | "42U · 18U used · 24U free · largest free 9U (U33–25)", from Inventory's Racks numbers (D38) | S | H | new (C2+) |
| Phys-3 | Rack blocks below 12px have only `title`; position never in the name (`RackElevation.tsx:328-354`); open is double-click only (`:351-352`) | Name "EDGE-17, switch, U10–12, Network B"; a key to open (Enter on a chosen unit or Shift+Enter) | S–M | H | separate Open rack button already in the review (DR §4.1, UR §8) |
| Phys-4 | Front elevation only (`RackElevation.tsx:212`) | Front \| Rear on the rack level, full-depth on both | L | M | needs the owner (D50/D33 + new data; demo first, D30) |
| Phys-5 | Jacks in an unlabelled `div` (`FaceView.tsx:400-404`); "selected" is a word in the label (`equipmentModel.ts:66`); blocked jacks `disabled` (`FaceView.tsx:232`) | `role="grid"`/`row`/`gridcell`, `aria-label`, `aria-selected`, `aria-disabled`; PageUp/Down for HDF rows | M | M | new |
| Phys-6 | Uplink via `aria-description` (`FaceView.tsx:246`), far end in `title` (`:249`) | Hover/focus status line including port state and uplink | S–M | M | already in the review (DR §4.2) |
| Phys-7 | "U12", "12–10", "U10" for the same idea (`RackElevation.tsx:243, 317`; `RackLevel.tsx:307`) | One `unitRange()`: "U10–12", low to high | S | M | new |
| Phys-8 | Mini racks show no free space | Faint "9U" runs at preview scale | S | M | new (C2+) |
| Phys-9 | Other-network blocks at opacity 0.4–0.45 (`physical.css:398-400, 463-465`) | Grey the stripe and plate, keep the tape label at full contrast | S | M | new (C2+) |
| Phys-10 | Pigtails' two lines (~24px) inside an 18px jack (`faceFit.ts:54`; `physical.css:1565-1568`) | Raise the floor in Pigtails or one line "9/10" below ~26px; check a 32-row screenshot | S | M | ties to DR §4.3 (needs the owner, D50) |
| Phys-11 | Reserved hatch in `--proposed` colour (`physical.css:1294-1300`) | Neutral hatch plus a corner glyph ([W3C, 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)) | S | M | new |
| Phys-12 | Go to peer / Switch to rear verbs only in `aria-label` (`EndpointDetail.tsx:150-185`) | A visible caption; name starts with the visible text | S | M | new |
| Phys-13 | ‹ › `aria-label` hides the visible name (`EquipmentBar.tsx:72-90`) | "Previous in this rack: EDGE-16" | S | L–M | new |
| Phys-14 | No step to the next rack at the rack level | ‹ › rack neighbours | S | M | new |
| Phys-15 | Free unit: Enter only after a library pick; Space ignored (`RackElevation.tsx:278-290`) | Enter/Space opens the add box at that unit | M | M | new |
| Phys-16 | Move within a rack only by drag or ⋯ Move | Alt+↑/↓ on a chosen block in a plan | M | L–M | new |
| Phys-17 | `scopeNote` and `faceMeta` join names (`explorerModel.ts:34-42`; `equipmentModel.ts:79-110`) | Return `TextPiece[]` | S | M | new (defect) |
| Phys-18 | Empty node says "No racks match." with no search (`NodeLevel.tsx:165`) | "No racks in this node yet." plus Add rack in a plan | S | L | new |
| Phys-19 | Rack search only above 12 racks (`PhysicalExplorer.tsx:498`) | From ~4 racks or >30 equipment | S | L | new |
| Phys-20 | Print sheet carries tutorial lines (`RackElevation.tsx:399-410`) | Date, revision, plan, used/free instead | S | L | new |
| Phys-21 | Connects to says "N places" for equipment lines (`ConnectsToCard.tsx:39-43`) | "N devices · M cables" | S | L | new |
| Phys-22 | "· N free" counts the shown side only (`EquipmentPage.tsx:192-201`) | "· 3 free on the front" | S | L | new |
| Phys-23 | Legend always lists the route; stale "purple" comment (`FaceView.tsx:95, 550-552`) | Conditional entry; fix comment | S | L | new |
| Phys-24 | "+" cursor for moves | `move` effect (with Phys-1) | S | L | new |
| Phys-25 | Raw px plate width (`RackElevation.tsx:446`) | A hardware-geometry token | S | L | new |
| Phys-26 | Route name parsed by regex (`PhysicalExplorer.tsx:590-591, 626-627`) | Pass `routeName` as data | S | L | new (defect) |
| Phys-27 | Network inside the pick head's meta string (`RackLevel.tsx:306-308`) | A `Chip` | S | L | new |
| Phys-28 | "Available" from 18px in the print elevation (`RackElevation.tsx:293`) | "U25–U17 · 9U free" like the compact rack | S | L | new |
| Grid floor | Face floor 18px + 2px gap | 24px floor, or a "Go to port…" box as the equivalent control; a Compact \| Large toggle | S–M | M | 24px already in the review (DR §4.3); both need the owner (D50) |
| Reserve | — | Rack unit reservations, hatched with a purpose | M–L | M | needs the owner (new data) |
| Focus | Go to peer opens the far jack, but focus may not land on it (`FaceView.tsx:180-182`) | Move focus to the jack; verify | S | M | related to DR §6.3 |
| Empty rack | — | In a plan: "Drop from the library, or pick an item and press Enter on a unit." | S | L | new |

Muted-block contrast (Phys-9), the Pigtails overflow (Phys-10) and the 12px block size (Phys-3) are inferred from CSS and constants; a `SHOTS=1` screenshot run would confirm them. Whether your sites mount equipment at the rear decides whether Phys-4 is worth a data change.

## The Inventory: keep what the user set, count what is there, print what technicians use

The Inventory's foundations are right (windowed table, pure query modules, saved views in the browser), but it forgets too much and counts too little. Clicking a list in its menu resets that list (INV-04), Edit columns is lost on reload (INV-02), and saved views overwrite by name without warning and stay highlighted after you change them. NetBox applies table preferences "automatically on subsequent visits" ([NetBox, User preferences](https://netboxlabs.com/docs/netbox/features/user-preferences/)), and Nautobot's saved views offer Update Current, Save As New, Set As My Default and an italic title for unsaved changes ([Nautobot, Saved Views](https://docs.nautobot.com/projects/core/en/stable/user-guide/platform-functionality/user-interface/savedview/)). Pill pickers list every value of the whole list with no counts, so Site == Main still offers DR's nodes that give zero rows; NN/g notes counts per facet value help users avoid empty results, especially with Apply-style batch filtering like this one ([NN/g, Applying filters](https://www.nngroup.com/articles/applying-filters/)). Screen readers hear "table, 30 rows" for 51,456 ports because the windowed table lacks `aria-rowcount`/`aria-rowindex` ([APG, Grid and table properties](https://www.w3.org/WAI/ARIA/apg/practices/grid-and-table-properties/)). For labels, practice is wrap-around labels at both ends ([DigiKey](https://www.digikey.com/en/articles/easy-to-apply-cable-labels-solve-maintenance-issues), via a search summary), filled by importing a CSV into the printer software ([Brady, CSV import](https://support.bradyid.com/articles/en_US/Knowledge/How-Do-I-Import-Data-From-a-CSV-File-into-Brady-Workstation)); Net-Top prints **one** label per cable on an A4 grid that matches no stock, and the 5,544-label PDF takes about 4.4 minutes.

| ID | Today (evidence) | Change | Effort | Impact | Mark |
|---|---|---|---|---|---|
| INV-01 | Save view always asks a new name; same name overwrites silently (`inventory/savedViews.ts:102-111`); changed view stays current (`InventoryPage.tsx:412-416, 437`); × deletes at once (`:445-454`) | "· changed" mark, Update "X" / Save as new…, Replace? confirm, Rename…, Undo on delete | M | H | new |
| INV-02 | Hidden columns session-only (`inventorySession.ts:21, 99`; `columns.ts:186-193`); fixed order (`Panes.tsx:141-153`) | `localStorage` per list, Reset, ↑/↓ order; CSV follows | S–M | M | new; browser-only like D38 |
| INV-03 | Lists always open fresh | A default view per list (star) | S | M | new |
| INV-04 | `setList` wipes the list's state (`inventorySession.ts:137-150`) | Restore last state; re-apply only the header network | S | H | new (defect) |
| INV-05 | `valueOptions` over all rows, no counts (`query.ts:137-161`; `InventoryPage.tsx:794-797`) | Faceted options with "Core 01 · 212", zeros dimmed last | M | H | new |
| INV-06 | Whole string is one substring test (`query.ts:72, 80-83`) | Words ANDed, "quoted" phrase, optional `-word` | M | M | new |
| INV-07 | CSV writes the listed rows only (`InventoryPage.tsx:327-339, 693-701`) | "Listed (N) \| Selected (M)" | S | M | new |
| INV-08 | Bulk edit shows counts, not rows (`BulkEditPane.tsx:190-211`) | "Show the N rows" with old → new | S | M | new |
| INV-09 | No `aria-rowcount`/`aria-rowindex`; scroll box has no role (`InventoryTable.tsx:107-121, 177-220`) | Add both; `role="region"` | S | M | new |
| INV-10 | Header checkbox has no indeterminate; when grouped selects folded rows too (`InventoryTable.tsx:134-139`; `InventoryPage.tsx:267`) | Indeterminate; "Select all N listed" ([Carbon, Data table](https://carbondesignsystem.com/components/data-table/usage/)) | S | M | Select all N matching already in the review (DR §7.1) |
| INV-11 | One click per row (`inventorySession.ts:200-201`) | Shift-click range, Esc clears | S | M | new |
| INV-12 | Hidden selected rows silently stay selected (`InventoryPage.tsx:246-251, 583-586`) | "12 selected (3 more hidden by filters · Clear them)" | S | M | new |
| INV-13 | Blanks sort as zero (`query.ts:89-96`) | Blanks last both ways | S | M | new (defect) |
| INV-14 | Sort buttons on unsortable columns (`InventoryTable.tsx:141-161`; `inventorySession.ts:183-184`) | Plain header | S | L | new |
| INV-15 | 150+ tab stops for 50 rows | `/` focuses the filter, "Skip to pager" (S); full grid (L) ([APG, Grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)) | S / L | M | new; `/` must agree with the backlog's Find anything |
| INV-16 | Ports' checkboxes all "Select 1" (`InventoryTable.tsx:245, 266`) | "Select EDGE-17 port 1", pieces kept apart | S | M | new |
| INV-17 | Picker opens all ticked; Select all ignores the find box (`ValuePicker.tsx:34-36, 71-84`) | "Only" per value; "Select the N shown" | S | M | new |
| INV-18 | "Site == all", "Operator ==" (`InventoryPage.tsx:808-811`; `model.ts:129`; `ValuePicker.tsx:55-58`) | "Site", "Site: Main Campus" | S | L | needs the owner (D37; UR §10) |
| INV-19 | One label per cable while the pane says "both ends" | "One per cable \| One for each end", near end first | S | H | new (defect); check with the owner (D38 detail) |
| INV-20 | Raster PDF only (`exportLabels.ts:13-63`) | "Download for a label printer (CSV)", UTF-8 BOM | S | H | amends D38 (needs the owner) |
| INV-21 | A4 sheet with padding and header matches no stock (`inventory.css:747-797`) | A "Sheet" choice: plain A4 or Avery L7162 99.1 × 33.9 mm ([Avery, L7162](https://www.avery.co.uk/product/address-labels-l7162-100)); verify margins | S–M | M | new |
| INV-22 | Print labels only on Cables and Work list (`model.ts:371-372`) | Also Ports and a cabled row's ⋯ | S | M | new |
| INV-23 | Raster labels, ~4.4 min for 5,544 (9.5 min for 705 pages in campus timings) | Vector text with an embedded Hebrew font (RTL shaping unverified) | M–L | L–M | needs the owner (D38) |
| INV-24 | CSV formula injection (`csv.ts:4-5`) | Prefix `'` on free-text cells starting with `= + - @`; test | S | M | new (security) |
| INV-25 | Menu counts ignore the header network (`InventoryPage.tsx:341-348`) | "37" with "37 of 412 on Network A" as the name | S | M | new |
| INV-26 | Problems promise Edit details that is not there (`problems.ts:117-120`; `model.ts:189-196, 310`) | Per-kind Fix… links, or reword | S / M | H | new (defect) |
| INV-27 | No counts per problem kind; empty is "No records." (`InventoryPage.tsx:633`) | Counts; good-news empty state listing what was checked | S | M | new |
| INV-28 | Every empty list says "No records." (`InventoryPage.tsx:623-634`) | Per-list empty states | S | L–M | new |
| INV-29 | No printable Work list | "Print work list…" with ☐ per step, plan, date, pages | M | M–H | new |
| INV-30 | Disconnects come last (`workList.ts:33-41`) | Disconnects first | S | M | needs the owner (D38's approved order); confirm a plan can disconnect and reconnect one port |
| INV-31 | Wording exposes the implementation (`InventoryPage.tsx:547, 656-659, 472`; `BulkEditPane.tsx:81-83`; `model.ts:105-106`) | "Grouped: all N records, no pages."; "Fixed 12 equipment."; "…"; "N records in G groups (2 folded)" | S | L | new |
| INV-32 | Bulk edit keeps rows ticked; no Clear | "12 selected · Clear" always | S | L–M | pairs with DR §7.4 |
| INV-33 | No right-aligned tabular numbers in `inventory.css` | Add | S | L | already in the review (UR §10) |
| INV-34 | Saved-view note shows raw keys ("net net-a") (`savedViews.ts:137-158`) | Column and pill labels with stored value text | S | L | new |

Already in the review and not repeated: Select all N matching, a frozen first column, disabled reasons in words, a batch bar that follows the selection, page size choices, 36px rows and calmer headers (DR §7.1–7.5, UR §10), the global Find anything, and missing `update_details` lines in Changes and the Work list (backlog).

## Planning, the Changes drawer and patching: three defects, then show conflicts before anyone asks

The draft lifecycle matches D17–D21, and buttons are already named by outcome ("Delete in plan", "Close without connecting"), as NN/g and GOV.UK advise ([NN/g, Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/); [GOV.UK, Button](https://design-system.service.gov.uk/components/button/)). Record has a double-send guard and the server is idempotent. Three real defects stand out (Plan-1, Plan-22, Plan-18 in the summary). Beyond them, the biggest gap is timing: a stale draft's conflicts appear only after pressing Update draft, though the read-only check already exists and Review calls it. NetBox Branching runs sync and merge as a **dry run by default** and lists every conflict in a Diff tab first ([NetBox Branching, Syncing & Merging](https://netboxlabs.com/docs/extensions/branching/using-branches/syncing-merging/)); Nautobot precomputes the merge when the review page renders ([Nautobot Version Control](https://nautobot-version-control.readthedocs.io/en/latest/version-control-operations.html)); GOV.UK's Check answers puts a Change link on every item of the review page ([GOV.UK, Check answers](https://design-system.service.gov.uk/patterns/check-answers/)). Showing conflicts up front applies nothing, so D19 holds. Long drafts (D16 one per building, bulk batches up to 500, D21) render every line always expanded; Figma's branch review folds changes per page ([Figma, Review branch changes](https://help.figma.com/hc/en-us/articles/5693123873687-Review-branch-changes)). Things not to borrow: NetBox's "acknowledge conflicts and merge anyway" and partial approval, which contradict D19/D20.

| ID | Today (evidence) | Change | Effort | Impact | Mark |
|---|---|---|---|---|---|
| Plan-1 | Details not counted or listed (`changeCount.ts:9-28`; `summary.ts:6-13`; `ChangesDrawer.tsx:109-132`; `DeleteDraft.tsx:49-50`; `draftLost.ts:4-5`; badge `App.tsx:400-428`) | Details group with one line per entry; count `details`; test that badge equals summary length | S–M | H | line already in the review and backlog; disabled Record and Delete count new (defect) |
| Plan-2 | Conflicts only after 409 (`useUpdateDraft.ts:36-42`; `StaleChanges.tsx:88-122`) | Run `checkPlan` on mount; "All N still fit" or "2 of N no longer fit" with Drop per line | S | H | new |
| Plan-3 | Review says "update the draft first" without a button; conflicts without Drop (`ReviewStep.tsx:134-161`) | Update draft and Drop inside the review | S | M | new |
| Plan-4 | Check reruns only on plan id/revision (`ReviewStep.tsx:64`) | Add `installedRevision` | S | M | new (defect) |
| Plan-5 | Undo removes dependents and says so only afterwards (`summary.ts:290-299`; `ChangeList.tsx:56-70`) | Inline "Undo EDGE-33 and its 4 cables? [Undo 5 changes] [Keep]" when dependents exist | M | M | new; confirm the server's dependent rules first |
| Plan-6 | Every line always expanded (`ChangeList.tsx:29-75`) | Disclosures; groups over ~20 start closed; find box over ~30 lines | S–M | M (H at campus) | new |
| Plan-7 | No created/updated time on plans (`shared/types.ts:139-173`) | `created_at`/`updated_at` (migration), "edited 2 days ago", sort by it | M | M | new (backend) |
| Plan-8 | Stale reads three ways (`InstalledChanges.tsx:74-77`; `changes.ts:27`; `StaleChanges.tsx:67`; `StaleCard.tsx:36`) | One chip, "Needs update" | S | L–M | new; wording your choice |
| Plan-9 | "Name · revision 14" in picker and toast (`changes.ts:23-29`; `App.tsx:242`) | "Name · N changes"; toast names the change | S | L–M | Undo in toast already in the review (DR §8.1) |
| Plan-10 | Two New draft forms disagree (`InstalledChanges.tsx:97-132` vs `DraftPicker.tsx:85, 115`) | One `NewDraftForm` | S | L | new (defect) |
| Plan-11 | Recorded plans as joined strings, inline styles (`InstalledChanges.tsx:139-141, 169-176`) | Reuse `ChangeList` read-only | S | L–M | new (defect against names rule) |
| Plan-12 | "This draft was recorded" without name or period (`App.tsx:302-306`) | ""Expansion" was recorded by Dana · 14:25. You are on Installed." | S | L | new |
| Plan-13 | One confirm whatever is lost (`DeleteDraft.tsx:41-79`) | Per-group counts for ≥50 changes; typed name left to you | S | L–M | new |
| Plan-14 | "aggregation switch", "passive panel" (`summary.ts:158`) | `kindLabel`, AGG/BB | S | L–M | new |
| Plan-15 | Removed lines lack a place (`summary.ts:223-233`) | "EDGE-17 · A03 U5 · with 3 cables" (feeds the Work list) | S | M | new |
| Plan-16 | Cable lines lack a label | Show the label once patching sets labels | S | L | already in the review (DR §9.1) |
| Plan-17 | Undo, Drop, Drop from plan, Remove in plan, Undo last for one command | One verb | S | L–M | needs the owner (D19) |
| Plan-18 | Lowercased names (`deletePreview.ts:75-79`; tests at `deletePreview.test.ts:30-39`) | Keep stored labels as pieces | S | M | new (defect) |
| Plan-19 | Confirms list raw cable IDs, title `Disconnect ${linkId}?` (`deletePreview.ts:162-199`) | Label, else two ends, as `TextPiece[]` | S–M | M | new (defect against names rule) |
| Plan-20 | Circuits listed without cap or who loses service (`deletePreview.ts:87-111`; `EditConfirms.tsx:52-58`) | Headline "3 switches lose their only way up" from `dependents`; cap 8 with Show all | M | H | new |
| Plan-21 | Every plan delete/disconnect confirms | One-click Disconnect with Undo when no circuit is cut | S | M | needs the owner (D18) |
| Plan-22 | Escape and × skip DoneConfirm (`PatchingScreen.tsx:289-293, 437-444, 751-766`) | One `requestClose()` | S | M–H | new (defect) |
| Plan-23 | Undo for the last cable only (`PatchingScreen.tsx:257-270, 620-640`) | Undo per made row | S | M | new |
| Plan-24 | A range of 48 needs 48 Undos | "Undo this range (48)" | M | M | needs the owner (D21) |
| Plan-25 | Taken far jacks create problem pairs (`range.ts:89-122`) | "Use the next free jack on the right" | M | M | new (inference, not a cited Device42 feature) |
| Plan-26 | Free count counts both sides (`patching.ts:219-225`; `PatchingScreen.tsx:520-524`; `LocationPicker.tsx:193`) | "24 free on Front" | S | L–M | new |
| Plan-27 | "already cabled (link-xyz)" (`range.ts:122`) | "already cabled to PANEL-B · 7" | S | L | new |
| Plan-28 | Names not isolated in patching (`PatchingScreen.tsx:599-602, 720`; `ConnectPopover.tsx:98-99`) | `Name`/`Pieces` | S | L (H for Hebrew) | new (defect against names rule) |
| Plan-29 | Bad count silently becomes 6 (`ConnectPopover.tsx:87`) | "1–500" hint, disable until valid | S | L | new |
| Plan-30 | Near equipment fixed for the screen's life (`PatchingScreen.tsx:94-95`) | ⇄ swap button | S–M | L–M | new |
| Plan-31 | Four selects only (`LocationPicker.tsx:92-199`) | "Find equipment…" above the selects | M | M–H | needs the owner (D28); same idea as Ctrl+K (DR §1) |
| Plan-32 | Up to 3 recent targets (`ConnectPopover.tsx:46-48`) | "In this rack: PANEL-A (12 free)" from `farDefault` | S | L–M | new |
| Plan-33 | Six "open a plan" wordings, none with a button (`PhysicalExplorer.tsx:258`; `EndpointEdit.tsx:32`; `containers.ts:34`; `LibraryItems.tsx:126`; `inventorySession.ts:82`; `InventoryPage.tsx:467`; `App.tsx:415`) | One component: "Installed is read-only. [Open "Expansion"] [New draft…]" ([NN/g, Modes](https://www.nngroup.com/articles/modes/)) | S–M | M | new |
| Plan-34 | "Plan: New draft" (`App.tsx:384-386`) | "Plan"; Changes opens on New draft | S | L | new (same as Frame-F11) |
| Plan-35 | Note placeholder is a sample (`ReviewStep.tsx:194`) | A hint under the field | S | L | new |
| Plan-36 | "Only record what is physically done." sits away from the button (`ReviewStep.tsx:168-175, 223-226`) | Directly above the button; name the draft in it | S | L | draft name already in the review (DR §8.3) |
| Plan-37 | Drawer head shows "N changes" only (`ChangesDrawer.tsx:107-110`) | "N changes · in 4 groups · current on Installed" | S | L | new |
| Revert | Recorded plans cannot be reverted | A "revert plan" that drafts the inverse | L | M | needs the owner (D20, locked 10) |

Approval states (Nautobot's approve/block) belong to M7. The notes suggest carrying Plan-8, 9, 12, 14, 15, 27, 28 and 33 together as one wording task.

## Switch models, details and history: restore D23 and make port fixes visible

Two findings here are real gaps, not polish. **Set model writes up to ~96 port fixes per switch that no screen ever shows** (`details/HistoryTab.tsx:16-28` reads equipment only and says so in a comment; `getChangeLog` has one caller), while its dialog promises they go to the switch's History; and **Edit port details offers Connector and Speed as closed lists**, so a model can define "QSFP28" that a person cannot type, against D23. The models page also drops a half-edited group table without asking. Industry practice confirms D51's design: NetBox and Nautobot copy components from the device type at creation and never retroactively ([NetBox, Device Types](https://netboxlabs.com/docs/netbox/en/stable/models/dcim/devicetype/); [Nautobot, Device Types](https://docs.nautobot.com/projects/core/en/stable/user-guide/core-data-model/dcim/devicetype/)), and Net-Top's Set model ("re-apply the type") is something neither has natively, a strength to keep. For history, NetBox ties every record of one request with a shared request ID so a bulk edit reads as one action ([NetBox, ObjectChange](https://netboxlabs.com/docs/netbox/en/stable/models/core/objectchange/)); Net-Top's rows of one fix share a transaction and a note, so grouping by time and note is natural (verify that `now()` is shared). For forms, GOV.UK asks for an error beside each field plus a summary, no `type="number"`, and hints instead of placeholders ([GOV.UK, Validation](https://design-system.service.gov.uk/patterns/validation/); [GOV.UK, Text input](https://design-system.service.gov.uk/components/text-input/)), and NN/g adds validating when the user leaves a field ([NN/g, form errors](https://www.nngroup.com/articles/errors-forms-design-guidelines/)).

| ID | Today (evidence) | Change | Effort | Impact | Mark |
|---|---|---|---|---|---|
| Model-1 | Port fixes never listed (`HistoryTab.tsx:16-28`); Set model's hint is false (`SetModelDialog.tsx:250-254`; port fixes at `models/model.ts:321-388`) | History lists the switch's port fixes, each prefixed with the port name; a backend "this equipment and its endpoints" filter is preferred over 96 calls; jack card gets a History link | M | H | new (defect) |
| Model-2 | Closed selects (`details/model.ts:59-77, 115-122`; `DetailsEditor.tsx:131-142`) vs datalists (`ModelEditor.tsx:216-234, 254-263`) | Text inputs with one shared datalist; check Inventory bulk edit too | S | H | new (defect, restores D23) |
| Model-3 | Editor remounts without a dirty check (`ModelsPage.tsx:60-68, 164-166`; `ModelEditor.tsx:61-66`) | Inline "Discard changes to C9300-48P? [Discard] [Keep editing]" | S | H | new for the models page; Edit details version already in the review (DR §6) |
| Model-4 | Each field its own entry (`HistoryTab.tsx:43-60`) | One entry per (time, note): "Set model C9300-48P · 50 changes", expandable | M | M | new |
| Model-5 | List shows name, maker, height, ports only (`ModelsPage.tsx:81-97`); delete says only "keep their ports" (`ModelEditor.tsx:312-315`) | "Used by 12 switches" via `renameTargets` (`model.ts:173-183`), link to Inventory; delete says it too | S | M | new |
| Model-6 | No duplicate | "Duplicate" opens a copy | S | M | new |
| Model-7 | Models made by hand only | Import from the CC0 community library ([devicetype-library](https://github.com/netbox-community/devicetype-library)); owner-neutral step: export/import our own models as JSON | L / S–M | M | import needs the owner (D51) |
| Model-8 | First error only, as one form line (`models/model.ts:35-63`; `planning/portGroups.ts:47-94`; `ModelEditor.tsx:284-288`) | `{row, field, message}`, `aria-invalid`, message under the row, summary below | S | M | new for models |
| Model-9 | Preview silently skips invalid rows (`previewFace.ts:19-20`) | A dashed empty bank "Group 2: names need {n}" | S | M | new |
| Model-10 | Limits not shown (`ModelEditor.tsx:272-275`; `portGroups.ts:4-5`) | "28 of 96 ports · 2 of 8 groups", amber near the limit | S | L–M | new |
| Model-11 | Groups cannot be reordered (`ModelEditor.tsx:236-271`) | ↑/↓ per row | S | M | new |
| Model-12 | New model pre-filled with 24×Gi1/0/{n} (`ModelEditor.tsx:17-27`) | Blank or quick-start buttons | S | L | new |
| Model-13 | `type="number"` (`ModelEditor.tsx:142-200`) | `inputmode="numeric"` | S | L | new |
| Model-14 | Examples in placeholders (`ModelEditor.tsx:125-232`; `DetailsEditor.tsx:171`) | Hints under the field | S | L | new |
| Model-15 | Column "From" | "First number" | S | L | new |
| Model-16 | No save confirmation (`ModelsPage.tsx:170-180`) | "Saved." status; "No changes" when unchanged | S | M | new |
| Model-17 | Name clash shown as a general line (`ModelEditor.tsx:94-95`) | Check the loaded list; message under Model name | S | L | new |
| Model-18 | Rename offer in a plan says "Update them from Installed." with no action (`ModelsPage.tsx:120-122`) | A link to Inventory (Installed) filtered on the old name | S | L | new |
| Model-19 | Button "Apply" (`SetModelDialog.tsx:264-272`) | "Set model on 3 switches" | S | M | new |
| Model-20 | Options lack manufacturer, fitting ones not first (`SetModelDialog.tsx:164-176`) | Fitting first, "Cisco · C9300-48P · 52 ports", "3 of 14 fit" | S | L | new |
| Model-21 | Lines only for the first switch (`SetModelDialog.tsx:204-209`; `setModelMany.ts:84`) | "Show each switch" | M | L | new |
| Model-22 | Fills only empty values | Opt-in overwrite | S | M | needs the owner (D51) |
| Model-23 | ">500" refused with "Select fewer switches" (`setModelMany.ts:13, 103`) | "About 9 switches fit in one request" | S | L | new |
| Model-24 | — | Focus the Model select on open | S | L | new |
| Model-25 | Escape loses typing; errors as one line; IP not parsed; "Save 2 changes" | — | — | — | already in the review (DR §6 items 1–3) |
| Model-26 | Duplicate serial found only by the server | Check on blur: "Already on EDGE-12" | S | M | new (D23 uniqueness) |
| Model-27 | No suggestions for Manufacturer/Model; matching is case- but not hyphen-tolerant (`models/model.ts:170-171`) | Datalists from library and in-use values; "matches the model … · Set model…" | S | M | new |
| Model-28 | Options read `active`, `copper`, `faulty` (`details/model.ts:85-120`) | `optionLabel` words | S | L | new |
| Model-29 | Joined titles (`PortDetails.tsx:47, 65`; `EquipmentDetails.tsx:52-56`; `DetailsEditor.tsx:112-114`) | Pieces | S | L | new (defect against names rule) |
| Model-30 | Mode-none messages without action (`EquipmentDetails.tsx:89-101`; `PortDetails.tsx:95-99`) | "[Switch to Installed]" | S | L | new |
| Model-31 | Toast says "2 fields" (`EquipmentDetails.tsx:74-76`; `PortDetails.tsx:77-79`) | Name the fields | S | L | new |
| Model-32 | Two history lists | One timeline | M | M | already in the review (DR §6 item 4) |
| Model-33 | Recorded plans do not say what they did here | "Added in", "Moved in", "Removed in" from `plan_objects` | M | M | new; check a read-only plan view exists to link |
| Model-34, 35 | Long values unclamped; absolute times only | Clamp with Show all; relative time with exact on hover | S | L | new |
| Model-36 | "—", "(empty)", "empty" (`DetailsEditor.tsx:44`; `details/model.ts:287`; `models/model.ts:235`) | One word | S | L | new |
| Model-37 | No user on change-log rows (`shared/types.ts:87-96`) | At M7, store the user name as text like NetBox's `user_name` | — | — | not before M7 |
| Model-38, 39 | No filter in the Add tab's switches (`planning/LibraryItems.tsx:180-187`); "1U · 24 + 4 ports (28)" (`:33-34`) | Filter above ~10 models; "1U · 28 ports (24 + 4)" | S | L | new |
| Model-40 | Enter in any model field saves | Leave; or Enter in the last row adds a row | S | L | new, low priority |
| Model-41 | Typed Model matching no library model | "Make a model from this switch" | S | L | possibly needs the owner (D51 scope) |
| Fields | No part number or full depth on models | Optional fields | S | L | needs the owner (D51 field list) |

## Engineering quality: healthy core, one big file, no linter, one big bundle

The core is healthier than most apps of this size: domain logic in pure tested modules, memoized React Flow nodes with module-level `nodeTypes`, no component reading `useNodes`/`useEdges`, a windowed Inventory, and lazy PDF/image libraries. React Flow's own performance advice (memoize nodes, avoid full arrays in components, collapse large trees) is already followed ([reactflow.dev, Performance](https://reactflow.dev/learn/advanced-use/performance)), so remaining performance work is **data and first-load parse, not canvas tuning**. The measured build has a **853.67 kB main chunk (270.77 kB gzip)** holding every feature, with app code 47% of it (Physical 88 kB, Planning 66 kB, Inventory 64 kB, Map 56 kB), and Vite warns about it. There is **no `React.lazy`, no Error Boundary and no linter**, yet `shared/lazy.ts:43` silences an `exhaustive-deps` rule that nothing runs. React's docs say `lazy` defers a view's code until first render and that a failed load throws to the nearest Error Boundary ([react.dev, lazy](https://react.dev/reference/react/lazy)); the views already mount conditionally (`app/App.tsx:1009-1049, 1136, 1154`), so they are natural split points. After a direct fix, `fixed` (`App.tsx:222-231`) invalidates **all of `['topology']`**, re-downloading the 7.7 MB installed snapshot (about 1.3 s on campus) plus every cached plan; TanStack recommends structured key factories so fetch and invalidation share one definition ([TanStack, Query keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys)). Several campus interactions on the dev server (drawer 0.5 s, Explore 0.89 s, Show on map 2.3–2.8 s) sit above web.dev's 500 ms "poor" line for INP ([web.dev, INP](https://web.dev/articles/inp)), though production numbers may be lower.

| ID | Today (evidence) | Change | Effort | Impact | Mark |
|---|---|---|---|---|---|
| Eng-1 | One 854 kB chunk; no `lazy`, no Error Boundary | `React.lazy` for Inventory, Physical, Trace, Models, Patching, planning dock bodies; one `Suspense` around the view switch only (the tree must never suspend after first load); idle prefetch with `whenIdle`; an Error Boundary with Reload; optional vendor `manualChunks`. Expected main chunk ~550–600 kB (estimate) | M | M–H | new |
| Eng-2 | No ESLint; a silenced rule (`shared/lazy.ts:43`) | ESLint with `eslint-plugin-react-hooks` `recommended-latest` and `typescript-eslint` ([react.dev, compiler install](https://react.dev/learn/react-compiler/installation)); `npm run lint` in handoff | S–M | H | needs the owner (dev dependency, way-of-work) |
| Eng-3 | `App.tsx` 1,413 lines: 14 `useState`, 8 `useEffect`, `Workspace` with 19 props and ~30 callbacks (`:561-946`), an inline `Explorer` feature (`:1195-1413`); unused `canFindFromDevice` (`:78`) | Pure moves, one per commit: Explorer to `features/explore/`; `useWorkspaceData`; `useWorkspaceActions` through one context; Toast to `shared/ui`; delete the import. Do not combine with Eng-1 | M | H | new |
| Eng-4 | Key literals in five files (`App.tsx:169-190`; `details/HistoryTab.tsx:22`; `physical/SiteCanvas.tsx:276`; `paths/useUplinks.ts:31`; `models/useSwitchModels.ts:19`); fix invalidates all topology; uplinks cached by revision with `staleTime: Infinity` | `shared/queries.ts` with `queryOptions` factories; invalidate installed, the open plan and that equipment's history, `refetchType: 'active'`; measure structural sharing on the 7.7 MB snapshot ([TanStack, render optimizations](https://tanstack.com/query/latest/docs/framework/react/guides/render-optimizations)); check whether a fixed name can leave an uplink mark stale | S–M | M | new |
| Eng-5 | TP-08 flaky (`e2e/trace-page.spec.ts:486-510`); `settledViewport` can return before the 300 ms pan starts (`e2e/helpers.ts:167-178`; pan at `HierarchyCanvas.tsx:421`) — a hypothesis | A `data-moving` mark from `onMoveStart`/`onMoveEnd`; wait for not-moving; audit the 12 `waitForTimeout`; confirm with `--repeat-each=50` | S | M | new |
| Eng-6 | `skipFonts: true // system fonts only` in `map/exportRoute.ts:197`, `physical/exportSheet.ts:31`, `inventory/exportLabels.ts:42`, but Plex fonts load via `@fontsource` (`shared/theme.css:1-5`) | Export one Hebrew route and compare; if fonts differ, embed once via `fontEmbedCSS`; fix the comment | S | M | new (possible defect) |
| Eng-7 | Label PDF raster per sheet: 9.5 min for 705 pages (`exportLabels.ts:33-52`) | A: reuse one canvas, JPEG, lower ratio, progress; B: vector text with Plex Sans Hebrew (RTL shaping untested) | M / L | M | B overlaps INV-23 (needs the owner, D38) |
| Eng-8 | ~30 hand `useCallback` in Workspace | React Compiler after Eng-2, keep existing memo, measure on campus ([react.dev, compiler](https://react.dev/learn/react-compiler/introduction)) | S–M | M | needs the owner (dependency) |
| Eng-9 | `@xyflow/react` 12.12.0; v13 is out ([reactflow.dev](https://reactflow.dev/)) | Upgrade after reading the migration notes; keep `onlyRenderVisibleElements` off for the tree ([ReactFlow API](https://reactflow.dev/api-reference/react-flow)) | M | L–M | new |
| Eng-10 | Free strict flags cost ~1 fix; `noUncheckedIndexedAccess` gives 737 errors | Turn on `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noImplicitOverride`; not the last one | S | L–M | new |
| Eng-11 | 2 of 105 Vitest files render components; no Testing Library | A few component tests for `DockView`, `PageHead`, `ConnectPopover`, `ValuePicker` | M | M | needs the owner (dependency) |
| Eng-12 | Unused `map/campusFixture.ts`; 22 unused exports; cycles `inventory/rows ↔ problems`, `rows ↔ racks` | Delete after checking; move row types to `inventory/rowTypes.ts`; occasional `knip` (ignore fonts and e2e `/src` imports) | S | L | new |
| Eng-13 | One global error string, ad-hoc toasts, no boundary | Top-level boundary; one "Could not load the topology · Retry" card (pairs with Frame-F3) | S | L–M | new |
| Inline | Inline `onInit` arrow on `<ReactFlow>` (`HierarchyCanvas.tsx:502-509`) | `useCallback` | S | L | new |

The safest order is: delete the dead import and turn on the free flags, fix TP-08, move `Explorer` out, lazy-load the views with a boundary, centralise query keys, extract the data and action hooks, and verify the export fonts; then ESLint, the compiler and component tests once you approve the dependencies. Measure each performance step on the production build (`vite preview`) as well as the dev server, with the existing `SCALE=1` campus spec, because dev-server numbers overstate module-loading cost.

## Conclusion

The pattern across all eight parts is the same: the design decisions are sound, and the defects sit at the **seams between them**. D52 moved the dock without moving focus; D23 was honoured in the model editor but not in Edit port details; Set model writes to a change log no screen reads; the "never join names" rule holds in components but leaks in toasts, confirms and exports; and counts drift because each screen computes its own (details missing from Changes, devices vs switches, "N free" for both sides, "places" vs "equipment"). Two shared fixes would close many items at once: a single pieces-based message and title path (toasts, confirms, exports, details titles), and one owner per count (a summary helper that the badge, confirms and lists all read, with a test that they agree).

The second lesson is that the field output is now the weakest link. On screen the app answers its questions well; on paper and in files it shows internal IDs, loses Hebrew, prints one label where TIA-606 expects two, and squeezes routes into strips. A print sheet built with the browser's own `@page` printing, label CSVs for the printer software, and cable labels everywhere a technician reads would turn the existing screens into documents people can carry into the rack room, mostly without touching a locked decision. Everything in this report rests on reading code and guidance; before building the larger items (semantic zoom, the print sheet, lazy loading), a short screenshot and measurement pass on the campus fixture would confirm the sizes, contrasts and timings the notes could only estimate.

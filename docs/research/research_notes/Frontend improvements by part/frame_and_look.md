# Frame and look: improvements (header, rail, dock, theme, shared UI, app-wide states)

Scope: `frontend/src/app/App.tsx` (shell), `app/styles.css`, `features/frame/*`, `shared/theme.css`, `shared/contrast.ts` (+ test), `shared/themeMode.ts`, `index.html`, `shared/ui/*`. Read on 2026-12-06 at branch `networks-c1` (22f23a8 + uncommitted backend work; no frontend frame files are modified in the working tree). File:line refs are under `frontend/` unless stated.

Earlier passes this builds on (do not repeat): `docs/history/design-review-2026-11-25.md` (DR), `docs/history/ui-research-2026-11-25.md` (UR), `docs/history/look-details-research-2026-11-26.md` (LD). Items already there are tagged **[already in the review: DR §x]** with only a status note (done / still open). Important context: DR was written when the dock was on the **right**; D52 moved it to the **left** (rail | dock | page). Several new findings below come from that move.

Effort: S ≤ half a day, M 1–3 days, L more. Impact: low / med / high. "⚑ Dxx — needs the owner" marks anything that would reopen a locked decision.

Contrast numbers below were computed with the same WCAG 2 formula as `shared/contrast.ts` and with APCA-W3 0.0.98G (script run locally in /tmp; not stored in the repo).

---

## 1. Where does the frame fall short of current best practice (navigation, dock/panel management, keyboard, focus, status messages, loading/error states)?

### Takeaway
The frame's layout is sound, but the D52 move of the dock to the left left the **DOM and focus order** behind (the dock is last in the DOM, so Tab goes rail → whole page → dock), the dock never moves or returns focus, a **failed background refetch unmounts the whole workspace**, and status/loading messages are thin (one 5 s toast in route teal, plain "Loading…" text, no refetch indicator, no page title). Most fixes are S.

### Cited Findings
- WCAG 2.4.3 Focus Order (A): focusable components must receive focus "in an order that preserves meaning and operability" — [W3C, Understanding 2.4.3](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html).
- WCAG 2.4.11 Focus Not Obscured (Minimum, AA, new in 2.2): "When a user interface component receives keyboard focus, the component is not entirely hidden due to author-created content"; sticky headers/footers and non-modal dialogs are the typical failures; toasts should "slide up" into unpopulated space; user-opened content passes if it can be dismissed (e.g. Escape) without moving focus — [W3C, Understanding 2.4.11](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html).
- WCAG 4.1.3 Status Messages and the live-region rule (region present before content changes) — already cited in DR §2.5 ([W3C 4.1.3](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html), [MDN live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions)).
- WCAG 2.4.2 Page Titled (A): web pages have titles that describe topic or purpose — [W3C, Understanding 2.4.2](https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html).
- Carbon: "Toast notifications are non-modal, time-based … short messages"; they "can timeout and … dismiss automatically after five seconds", so the information must be findable elsewhere later; toasts "should always be easily dismissed"; inline notifications "show up in task flows" and persist until dismissed; each status has its own colour and icon (success green, error red); toasts come from the top right — [Carbon, Notification usage](https://carbondesignsystem.com/components/notification/usage/).
- VS Code: "The Activity Bar and the Primary Sidebar are tightly coupled": an Activity Bar item opens the sidebar with that container's views (no second tab row); a Status Bar carries workspace-level context — [VS Code UX guidelines, overview](https://code.visualstudio.com/api/ux-guidelines/overview).
- WAI-ARIA APG Tabs (arrows between tabs, `tabpanel`, `aria-controls`) — already cited in DR §2.4 ([APG Tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)).
- Response-time limits: ~1 s keeps the flow of thought; beyond ~10 s users need progress feedback — [NN/g, Response times: the 3 important limits](https://www.nngroup.com/articles/response-times-3-important-limits/).

### Inferences
The improvements, big to small. Each: **today** (evidence) → **change** → **why** · effort · impact.

**F1. Dock focus order is wrong since D52 (new, high).**
- Today: DOM order in `src/app/App.tsx:352-525` is header → `nav.tool-rail` (394) → `<main>` (inside `Workspace`, 997) → `DockBody` portals → `<Dock>` (517). CSS grid (`app/styles.css:14-33`) draws the dock in column 2, *before* the page. So after a rail click, Tab goes into the whole page (an Inventory table, a face of 48 jacks) before reaching the dock the user just opened.
- Change: render `<Dock>` between the rail and the page in the DOM (the grid already positions it; slots are context-based so order is free), and keep `main` after it.
- Why: WCAG 2.4.3 (above); D52 changed the visual order without the DOM order. · S · high.

**F2. Opening and closing the dock does not manage focus (new; DR §12.3 asked only for focus on open).**
- Today: `features/frame/DockView.tsx:127-151` closes on Esc/× with `dockSession.close()` and never calls `.focus()`; the dock is then `hidden` (157), so focus that was inside it falls to `<body>`. A rail click opens the tab without moving focus.
- Change: on rail-open, focus the dock's `h2` (give it `tabIndex={-1}`); on close (Esc, ×, same rail icon), return focus to the rail button that owns that tab (or to the element that was focused before open). ui-spec §1 already promises this: "Escape closes a confirm, form, popover or pane, and focus returns to the button that opened it" — the dock breaks the spec's own rule.
- Why: WCAG 2.4.3; ui-spec §1. · S · high.

**F3. A failed refetch throws away the workspace (new, high).**
- Today: `App.tsx:322-325` `error = topology.error ?? installed.error ?? plans.error`, and `App.tsx:435-442` renders the full-screen "Cannot load the workspace" card **instead of** `<Workspace>` whenever `error` is set — even when `data` is still present (TanStack Query keeps `data` and sets `error` after a failed refetch; `retry: 1` in `src/main.tsx:11`). Any refetch after a save/fix/record that hits a hiccup unmounts the Workspace: selection, viewport and Physical location are lost — against ui-spec §1 "Stable: … never remounts".
- Change: full-screen card only when there is no data yet; with data, keep the workspace and show a persistent inline banner under the header ("Could not refresh · showing data from 14:02 · Retry"), role="alert" once.
- Why: Carbon: inline notifications for task-flow status that persist until dismissed; ui-spec "Stable". · S · high.

**F4. No sign of background work (new, med).**
- Today: `isFetching` is not used anywhere in `src/` (grep). After a fix or save, `refresh()` (`App.tsx:214-219`) refetches with no indication; `Loading infrastructure…` (`App.tsx:447`) is plain text with no `role="status"`/`aria-busy`; feature loads are similar plain lines (`physical/SiteCanvas.tsx:326`, `details/HistoryTab.tsx:31`, `models/ModelsPage.tsx:77`).
- Change: a 2px indeterminate bar along the header's bottom edge while any query `isFetching` (`useIsFetching()`), shown only after ~400 ms so quick refetches don't flash; `aria-busy="true"` on `main` meanwhile. Make the first-load message `role="status"`. Reduced motion: a static bar.
- Why: NN/g response-time limits; VS Code puts workspace-level progress in fixed chrome rather than over content. · S · med.

**F5. Status toast: wrong colour, too short, not persistent [partly already in the review: DR §2.5].**
- DR §2.5 (always-mounted live region, `--t-sm`, hover-to-keep, Undo) is **still open**: `App.tsx:518-522` still mounts `role="status"` only when a message exists; `styles.css:498-512` still `--t-xs`; timer still 5000 ms (`App.tsx:212`).
- New on top: (a) the success toast is drawn in **route** colours (`background: var(--route-soft); border: 1px solid var(--route)`, `styles.css:505-506`); teal means "the selected route" (D33, ui-spec §1 "the selected route is teal"), and `--success`/`--success-soft` exist unused for this (`theme.css:63-64`). Use them plus a lucide `check` icon instead of the text glyph "✓ " (`App.tsx:521`), which screen readers read as "check mark". (b) Position: bottom-centre over the page (`styles.css:500-503`); move it to a corner of the page area away from the bottom action bars, per 2.4.11 and Carbon's corner placement. (c) Error toasts (`App.tsx:1164-1185`) are `role="alert"` with a 16px icon close (`aria-label="Dismiss error"`); fine, but give them `--danger-soft` + icon for parity. (d) A message log: since a toast vanishes, keep the last ~10 messages in the Changes tab or a small "Recent" list (Carbon: "users should be able to find the information elsewhere later").
- Why: D33 "colour only where it means something"; Carbon notification. · S · med.

**F6. Status messages join names into strings (new, med; RTL).**
- Today: `notify(message: string)` (`App.tsx:209-213`); messages such as `` `Saved ${plan.name} · revision ${plan.revision}` `` (`App.tsx:242`), `` `“${plan.name}” now sits on the current Installed.` `` (`features/planning/StaleCard.tsx:34`) and `recordedMessage` (`features/planning/changes.ts:82-90`) build one string around a user-given name. CLAUDE.md: "Never join names into one string for display."
- Change: let `notify` take `TextPiece[]` (`shared/textPieces.ts`) and render names with `<Name>` (a `bdi`), like the rest of the UI. Drop "· revision N" from the save message (the user does not need the revision number; "Saved to <plan>" suffices) — wording.
- Why: W3C i18n: wrap run-time text of unknown direction in `bdi`/`dir=auto`; a number after an opposite-direction phrase can "spill over" into it, and commas/other punctuation trigger it in Gecko and Blink — [W3C, Inline markup and bidirectional text](https://www.w3.org/International/articles/inline-bidi-markup/). · S · med.

**F7. The browser tab never says where you are (new, med).**
- Today: `index.html:7` `<title>Net-Top · Network Studio</title>`; `document.title` is never set (grep).
- Change: set the title from view + context + place, e.g. "EDGE-17 · Physical · Plan “Floor 2” — Net-Top", and prefix "DEV · " / "TEST · " outside production (the env badge is hidden below 900px, `styles.css:645-647`). Pairs with DR §2.1 (URL state).
- Why: WCAG 2.4.2; also helps people with several tabs (installed vs a plan). · S · med.

**F8. Dock tab row overflows with no visible way to scroll (new, med).**
- Today: tabs are Node, Inspector, Explore, Add, Changes, + Networks/History (`features/frame/dock.ts:89-99`). At 13px with 8px padding each (`frame.css:63-72`) six tabs + × exceed the 380px dock; the row scrolls with `scrollbar-width: none` and a hidden WebKit scrollbar (`frame.css:57-62`) and only a fade marks more (`frame.css:29-51`). A mouse user without horizontal wheel cannot reach hidden tabs except via the rail.
- Change (no decision touched): small chevron buttons at the faded edges, or drop the padding to `--s-2` and the selected weight to 500 so the common set fits. Bigger option: the rail already selects Inspector/Explore/Add/Changes (VS Code couples activity bar ↔ sidebar with no second tab row), so the dock head could show only the panel title plus the *contextual* tabs (Node, History, Networks) — **⚑ D43/D52 (the dock's tabs) — needs the owner**.
- Also: dock tabs have no hover style (`frame.css:63-77` has none) — add `--surface-hover`. · S (chevrons) / M (title-only head) · med.

**F9. Dock tabs keyboard pattern [already in the review: DR §2.4] — still open.** `DockView.tsx:161-181` still lacks arrow keys, roving tabindex, `aria-controls`, and the bodies (`DockView.tsx:193-198`) lack `role="tabpanel"`. Note the dock has *two* body slots (`dock-body`, `dock-details`); the `tabpanel` role/label must follow whichever is visible. · S · med.

**F10. Rail buttons: names, state and disabled Add (partly new).**
- [already in the review: DR §2.3, UR §2] visible captions under rail icons and a quieter active state — still open (`styles.css:188-191`: active is a full `--g12` fill).
- New: accessible names are verbs that clash with `aria-expanded`: "Add equipment library", "Open explorer", "Open inspector" (`App.tsx:397-399`) read as "Open inspector, expanded, button". Use the tab names: "Add", "Explore", "Inspector", "Changes (3)"; add `aria-controls` to the dock id. "Add equipment library" is also ungrammatical.
- New: in Installed the Add button is `disabled` with `title="Add: open a plan first"` (`App.tsx:404-406`); a disabled button cannot be focused, so the reason never reaches keyboard or screen-reader users. Use `aria-disabled="true"` + a visible tooltip on focus, or hide Add in Installed (ui-spec §2 already says "Add … a plan only").
- New (dark): the active rail square is `--g12` = `#e7ecf1` in dark (`theme.css:112`), the brightest object on a dark screen (14:1 against the surface). The UR §2 "pale selected square + 2px ink bar" fix matters more in dark.
- Rail icons use lucide's default stroke 2 forced to 18px (`styles.css:184-187`); LD §5.5 says 20px / stroke 1.5 for the rail — still open. · S · med.

**F11. Header: long plan names and control heights.**
- [already in the review: UR §2] all header controls at 32px — still open: network `select` is 30px (`styles.css:89-97`), segment buttons are padding-sized.
- New: the Plan button shows the full plan name (`App.tsx:381-387`) with no max width or truncation (`styles.css:98-110`); the header is a single non-wrapping flex row (`styles.css:34-46`), so a long (or Hebrew) plan name pushes Light|Dark and the env badge off-screen at 1280px. Give the name `.name-cut` with `max-width: ~22ch` (the `Name` `title` already holds the full name).
- New: "Plan: New draft" (`App.tsx:386`) is shown when no draft exists, but clicking it creates nothing — it lands on "Create or select a plan in Changes to begin." (`App.tsx:449-452`). Label it "Plan" (no name) and let that message carry a primary **New draft** button rather than pointing to the dock in words. Wording/empty state.
- New: the network chooser's visible label is "Network" but its accessible name is `aria-label="Show network"` (`features/map/MapControls.tsx:62-66`), overriding the `<label>`. Remove the `aria-label` so name = visible label (WCAG 2.5.3 Label in Name, [W3C](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html)). · S · med.

**F12. Comparable shells: what to borrow.** NetBox, Nautobot: left navigation menu + top search + user menu (theme toggle inside the user menu; NetBox stores it in `localStorage['netbox-color-mode']` and had a dark-mode flicker bug fixed by reading it early — [NetBox plugin UI docs](https://netboxlabs.com/docs/netbox/plugins/development/user-interface), [netbox#15340](https://github.com/netbox-community/netbox/issues/15340)). Net-Top's first-paint script (`index.html:8-26`) already avoids that flicker. NetBox Branching lets users "activate the branch" and "switch between them seamlessly while navigating the web UI" — the same idea as Installed | Plan — [NetBox Branching](https://netboxlabs.com/docs/extensions/branching/). Linear/Figma: quiet chrome, canvas first (UR §2, already cited). Borrowable: (a) a global search in the header [already in the review: DR §2.2, still open]; (b) VS Code's status-bar idea: a slim bottom line for workspace state (revision, "refreshing…", last saved time, environment) would give F4/F5 a permanent home — **⚑ D43 (44px header, nothing else in the frame) — needs the owner**; (c) the theme choice in a settings/user menu rather than permanent header space — **⚑ D52 ("Light | Dark in the header") — needs the owner**.

**F13. Landmarks and headings (new, low-med).**
- `<main>` exists only inside `Workspace` (`App.tsx:997`): during loading, error, "Create or select a plan" and the stale card there is no `main` landmark. Move `<main>` up to wrap that whole slot in `App`.
- Conceptual (the tree) has no `h1` (only `PageHead` pages have one; grep: Trace, Physical, Models, EquipmentBar, Inventory, PrintSheet). Add a visually hidden `h1` ("Conceptual · <network>") so heading navigation has a top. · S · low-med.

**F14. Skip link, shortcuts sheet, Ctrl+K [already in the review: DR §12.1, §12.2, §2.2] — all still open** (no skip link, no `?`, no Ctrl/⌘+K: only `TraceCanvas.tsx:79` reads modifier keys). · S/M · med.

**F15. Dead CSS from the removed Trace tab (new, low).** `features/frame/frame.css:134-214` styles `.trace-results`, `.route-row`, `.dock-note`, `.trace-explanation` — no `.tsx` uses them (grep finds only CSS). D49 removed the Trace tab. Delete. · S · low.

### Gaps
- I could not run the app (no servers per instructions), so tab-row overflow widths (F8) and header overflow at 1280px (F11) are estimated from CSS and label lengths, not measured.
- I did not verify every `notify` call site's wording beyond those listed; a full copy audit would need the running app.
- No primary documentation found on exactly where NetBox 4 and Nautobot place the theme toggle and search; the shell comparison relies on their plugin docs and general knowledge of their UIs.

---

## 2. How do comparable tools structure their shell, and what is worth borrowing?

### Takeaway
DCIM tools (NetBox, Nautobot) use a classic left menu + top search; pro editors (VS Code, Figma, Linear) use an activity bar that directly drives one side panel, with quiet chrome and a status area. Net-Top already matches the editor model (D43/D52); the borrowable parts are global search, a status area for workspace state, and letting the rail be the only tab switcher (the last two need the owner).

### Cited Findings
- VS Code: Activity Bar ↔ Primary Sidebar "tightly coupled"; Status Bar "provides contextual information about the workspace"; notifications carry info/warning/error and can show progress — [VS Code UX guidelines](https://code.visualstudio.com/api/ux-guidelines/overview).
- NetBox: light/dark toggled by the user, kept in `localStorage['netbox-color-mode']`, event `netbox.colorModeChanged` — [NetBox UI docs](https://netboxlabs.com/docs/netbox/plugins/development/user-interface); first-paint flicker reported in v4.0 because the theme was read after DOM load — [netbox#15340](https://github.com/netbox-community/netbox/issues/15340).
- NetBox Branching: activate a branch and switch "seamlessly while navigating the web UI"; a Share button appears on object pages when a non-main branch is active — [NetBox Branching](https://netboxlabs.com/docs/extensions/branching/).
- Carbon toasts top-right, stackable, dismissible — [Carbon](https://carbondesignsystem.com/components/notification/usage/).

### Inferences
- **Borrow NetBox Branching's "share this object in this branch"**: Net-Top's plan is already in the URL (`?plan=`, `App.tsx:196-202`); a "Copy link" in `PageHead` actions would give the same, once DR §2.1 (location in the URL) lands. S after DR §2.1 · med.
- **Sync the theme across tabs** like NetBox's change event: `ThemeSwitch` (`features/frame/ThemeSwitch.tsx:17-25`) does not listen to the `storage` event, so a second open tab keeps the old theme until reload. Add a `storage` listener in `themeMode.ts`. S · low.
- **No way back to "follow the system"** once Light or Dark is clicked (`themeMode.ts:30-36` only stores; nothing clears). A third "Auto" segment is the common pattern (GitHub, macOS) — **⚑ D52 specifies "Light | Dark" — needs the owner**; a non-decision alternative: Alt-click / a line in the switch's tooltip "Reset to system". S · low.
- See F12 for search/status-area/theme placement.

### Gaps
- Device42 and Sunbird dcTrack shells: no primary docs fetched (both are behind sales/demo walls); not compared.

---

## 3. Theme/tokens: contrast, density and token-structure issues in light and dark (WCAG 2.2 and APCA)

### Takeaway
All 40+ pairs in `contrast.test.ts` pass WCAG 2, but the test misses pairs that the UI actually uses: the **selected state of every segmented control is under 3:1** (it relies on a 1.04:1 fill change and a 1.4:1 hairline), the **plan band is 1.05:1 in dark** (the mode signal nearly vanishes), and APCA shows **dark-theme muted text at Lc ≈ 62** (below Lc 75 for small dense text) although WCAG 2 says 8.5:1. There is no `forced-colors` support at all.

### Cited Findings
- WCAG 1.4.11 Non-text Contrast: visual information needed to identify UI components **and states** needs 3:1 against adjacent colours — [W3C, Understanding 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).
- APCA thresholds: Lc 90 preferred body text; **Lc 75 "the minimum level for columns of body text"**; **Lc 60 "minimum … for content text that is not body"** (e.g. 16px bold, 24px regular); Lc 45 larger/heavier text; Lc 30 placeholder/disabled; Lc 15 minimum for discernible non-text (anything below "invisible") — [APCA in a Nutshell](https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell).
- forced-colors: "`box-shadow` is forced to 'none'", `background-color` is replaced by system colours; use a border with a system colour (e.g. `ButtonText`) instead — [MDN, forced-colors](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors).
- LD §4.6 recommended no dark mode; D52 (2026-11-26) approved one anyway — the dark values in `theme.css:91-162` come from the D52 demo.

### Inferences
Measured pairs (WCAG ratio / APCA Lc; light | dark; tokens from `src/shared/theme.css`):

| Pair (where used) | Light | Dark | Verdict |
|---|---|---|---|
| Selected segment fill `--surface` vs well `--surface-sunk` (`.seg`, `.view-switch`, `.context-switch`; `theme.css:418-424`, `styles.css:111-117`) | 1.04 / Lc 0 | 1.04 / Lc 0 | fails 1.4.11 as a state cue |
| Its hairline `--border` (g6) vs well | 1.40 / 18.9 | 1.68 / 0 | fails 3:1 |
| Selected text `--text` vs unselected `--text-muted` (g12 vs g11) | 2.32 | 1.66 | not a 3:1 cue either |
| Plan band `--plan-band` vs `--surface` (the mode signal, D43) | 1.10 | **1.05** | near invisible in dark |
| Plan edge `--plan-edge` vs floor | 1.28 | 2.18 | weak |
| `--text-muted` on `--surface` (all meta lines, dock subtitles, rail icons) | 6.21 / Lc 81 | 8.52 / **Lc −62.7** | WCAG pass; APCA below 75 in dark |
| `--text-faint` on `--surface-sunk` / floor | **4.40 / 4.06** | 6.50 / Lc −48 | light fails 4.5 off-card (token unused today, see T5) |
| `--border-field` (g9) on `--surface-sunk` | 3.08 | 4.90 | pass (barely, light) |
| `--border` (g6) vs `--surface` (card and dock edges) | 1.45 / Lc 21.5 | 1.61 / Lc 0 | decorative OK; in dark APCA says invisible (<15) |
| White on `--route` (dark `#2fb39b`) | — | 2.61 | fail if any code puts `--on-fill` on `--route` (jacks use `--route-jack`, OK) |
| `--warn-text` / `--danger` / `--success` on their softs | ≥5.4 | ≥6.2 | pass |

**T1. Segmented controls: make the selected state ≥3:1 (new, high; affects View, Installed|Plan, Light|Dark, Front|Rear).** Today the chosen segment is told apart by a 1.04:1 fill, a 1.4:1 ring and weight 500. Change: selected = `--g12` fill with `--on-ink` text (Carbon content switcher style), or keep the white chip and add a 2px `--g12` bottom/inset bar; also add these pairs to `CHECKS` in `src/shared/contrast.test.ts`. Why: WCAG 1.4.11 states clause. Check against UR §2 (which wanted header chrome quieter) — a 2px bar keeps it quiet. S · high.

**T2. Plan mode must stay obvious in dark (new, high).** `--plan-band: #26220f` on a `#181e25` surface (`theme.css:150-151`) is 1.05:1; the amber reading depends on hue alone, and the only other cue is the Plan segment (T1 problem). Change, within D43 ("a 44px header that turns amber in a plan"): a 2px `--highlight-edge` bottom border on the header in a plan (light 3.0:1, dark 8.8:1 against the surface), and the Plan segment filled `--highlight-soft` with `--warn-text`. Why: NN/g modes (DR §2 cites it); WCAG 1.4.11. S · high.

**T3. Dark muted text is weaker than WCAG 2 suggests (new, med).** APCA Lc −62.7 for `--text-muted` (g11 `#b0bac4`) on `--surface`, and −63 on `--surface-sunk`; used at 12–13px for meta, crumbs, dock subtitles, inactive tabs. APCA asks Lc 75 for dense reading text. Change: lift dark g11 toward `#c4cdd6` (≈ Lc −72) and g10 toward `#a9b3bd`; recheck. WCAG 2 is the conformance bar; APCA is guidance (WCAG 3 draft), so treat this as a readability tune, not a failure. S · med.

**T4. Dark hairlines vanish (new, low-med).** `--border` g6 `#36414c` on `--surface` is 1.61:1 / Lc 0 (APCA: under Lc 15 is "invisible"). Dock edge, card edges and table dividers may disappear on a dim laptop. Change: dark g6 → about `#414d59`; keep `--border-subtle` as is. S · low-med.

**T5. Contrast test covers tokens, not usages (new, med).** `contrast.test.ts` CHECKS (lines ~67-110) test `--text-faint` only on a card and never test: selected segment vs well, plan band vs surface/edge, `--text-muted` on `--plan-band` (header label "Network", 5.66 light / 8.09 dark, passes), `--danger` on `--plan-band`, focus on `--plan-band` and on `--surface-selected`, rail badge text on `--surface-sunk`. Add these, plus an optional APCA check in the same table (≈25 lines of code, the same formula). `--text-faint` is defined but used by no stylesheet (grep) — either remove it or darken light g10 so it passes on sunk/floor before someone uses it. S · med.

**T6. No forced-colors (Windows High Contrast) support (new, med).** `forced-colors`/`prefers-contrast` appear nowhere in `src/`. Box-shadows are dropped there, so: the selected segment (`box-shadow: 0 0 0 1px`, `theme.css:423`, `styles.css:116`), the selected trace row's inset bar, the rail's active fill (background replaced), and `select/input:focus-visible` (`outline: none` + inset box-shadow, `theme.css:319-324`) all lose their state cue or focus ring. Change: one `@media (forced-colors: active)` block in `theme.css`: `outline: 2px solid Highlight` for focus on fields, `border: 1px solid Highlight` / `forced-color-adjust` on selected segments and the active rail button, `CanvasText` hairlines. Why: MDN forced-colors. S · med.

**T7. Opacity still used for state [partly already in the review: DR §11.4, LD §5.4].** `.chip.muted { opacity: 0.45 }` is still at `theme.css:570-572` (DR §11.4 still open); other opacity states: `physical.css:399, 464, 1487`, `paths.css:38`, `pathBar.css:427`, `map.css:392`, `inventory.css:71`. LD §5.4 rule "disabled is drawn with colours, never opacity" is applied to `.btn` but not these. S · low-med.

**T8. Global hover filter is theme-blind (new, low).** `app/styles.css:11-13` `button:hover:not(:disabled) { filter: brightness(0.98) }` darkens every button by 2% — invisible on dark surfaces and on top of each control's own hover. Remove it; the tokens (`--surface-hover`) carry hover. S · low.

**T9. `index.html` leftovers (new, low).** `<meta name="theme-color" content="#6554d9">` (`index.html:6`) is a purple from the prototype, unrelated to the palette and the same in both themes; use two metas with `media="(prefers-color-scheme: …)"` set to `--surface`, and update it in `applyTheme`. No favicon (no `public/`, no `<link rel="icon">`): add one (an env-tinted icon for DEV/TEST would help with F7). Brand reads "net top" (`App.tsx:353-358`, a leftover `span` restyled to `inherit` at `styles.css:58-60`) while the title says "Net-Top · Network Studio": pick one product name. S · low.

**T10. Token structure notes (low).** Dark `--g3` (floor, `#0e1216`) is darker than `--g1` (`#151a20`), so the grey scale is not monotonic in dark (`theme.css:99-101`); `--surface-sunk` = g1 is *lighter* than the floor but darker than surface — fine visually but confusing for anyone reasoning "g1 = lightest". Document it in the comment or rename to roles only. `--on-ink: var(--surface)` makes the primary button's text dark in dark mode — correct, but the active rail and primary buttons become the brightest objects (see F10). Density tokens (`--h-control` 32, `--h-input` 34, `.seg button` 26px, `.page-actions .btn` 28px, `theme.css:249-251, 410, 666`) give four control heights in one header/page head; LD/UR asked for one control height per size — keep 32 in the header, 28 only in dense rows. S · low.

### Gaps
- APCA results are computed with the published 0.0.98G constants in a local script; not cross-checked in the official APCA calculator.
- Network colours (D53/D54, C1 in progress) were not reassessed here; LD §4.3 covers them and the work is under way.

---

## 4. Small things: wording, tooltips/aria-labels, hit targets (WCAG 2.5.8), reduced motion, RTL

### Takeaway
Hit targets are mostly fine (rail 38px, dock × 28px, segments 26px); only the breadcrumb links (~16px) and Back (22px) lean on the spacing exception. The bigger small things are: `Name` puts a `title` tooltip on every name, `Field` doesn't connect hint/error to its control, reduced motion skips JS-driven pans, and a few labels are inconsistent.

### Cited Findings
- WCAG 2.5.8 Target Size (Minimum, AA): targets at least 24×24 CSS px, or spaced so a 24px circle centred on each does not overlap another target or circle; inline targets in sentences are exempt — [W3C, Understanding 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).
- WCAG 2.5.3 Label in Name — [W3C](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html).
- WCAG 1.4.13 Content on Hover or Focus; tooltips only repeat — already in LD §5.8 ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html)).
- WCAG 3.3.1 Error Identification and the ARIA practice of `aria-describedby`/`aria-invalid` for field errors — [W3C, Understanding 3.3.1](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html).
- W3C bidi: `bdi` behaves as `dir=auto` and isolates; spillover with numbers/punctuation — [W3C i18n](https://www.w3.org/International/articles/inline-bidi-markup/).
- APG Breadcrumb: `nav` labelled "Breadcrumb", an ordered list, `aria-current="page"` on the current item — [W3C APG, Breadcrumb](https://www.w3.org/WAI/ARIA/apg/patterns/breadcrumb/).

### Inferences
**S1. `Name` adds a native tooltip to every name (new, med).** `shared/ui/Name.tsx:15` sets `title={text}` always. Every name in every table, card and crumb shows a slow native tooltip even when fully visible, some screen readers announce it again as a description, and it cannot be reached by keyboard (WCAG 1.4.13 / LD §5.8 "a tooltip only repeats"). Change: add the `title` only when the element is actually cut (`scrollWidth > clientWidth`, checked on pointer enter) or only with `className="name-cut"`. S · med.

**S2. `Field` does not tie hint and error to the control (new, med).** `shared/ui/Field.tsx:20-31` passes only `id`; the hint and the error spans have no ids, so the control has no `aria-describedby` and no `aria-invalid`. Change: pass `{ id, describedBy, invalid }` to `children`. The error's `role="alert"` (line 27) fires on every render where it is present; keep it but also make it reachable from the field. Why: WCAG 3.3.1, 1.3.1. Related to DR §6.2 (errors next to the field), which is about placement, not wiring. S · med.

**S3. Breadcrumb markup and targets (new, low).** `shared/ui/PageHead.tsx:32-66`: `aria-label="Breadcrumbs"` (APG: "Breadcrumb"), no `ol/li`, and the Back button sits inside the breadcrumb `nav`. `.crumb-link` has `padding: 0` (`theme.css:610-621`) → a ~16px-tall target; `.crumb-back` is 22px tall (`theme.css:589-603`). Both probably pass 2.5.8 only through the spacing exception (separators give room). Change: `ol` list, Back outside the `nav`, crumb links `min-height: 24px` with `padding-block: var(--s-1)`. S · low.

**S4. Reduced motion stops CSS only [already in the review: LD §5.10] — still open.** `theme.css:326-332` disables transitions, but JS-driven motion (React Flow pans, `scrollIntoView` smooth, the dock tab row's scroll) is not checked: grep finds no `prefers-reduced-motion` in `.ts/.tsx`. Add one `prefersReducedMotion()` helper in `shared/` and pass `duration: 0` / `behavior: 'auto'`. S · low-med.

**S5. Wording inconsistencies (new, low; each S).**
- Rail names vs tab names vs tab titles: rail "Open explorer" / tab "Explore" / title "Explore infrastructure"; rail "Add equipment library" / tab "Add" / title "Equipment library"; tab "Changes" / title "Changes & plans" (`App.tsx:397-408`, `dock.ts:101-125`). One noun per panel: Explore, Add, Inspector, Changes; the `h2` can add a subtitle.
- Dock subtitles: Inspector's "Select equipment on the map to inspect it" (`dock.ts:131`) is an empty-state sentence shown as a permanent subtitle, and "the map" is wrong on Physical/Inventory. Make it the inspector's empty state only ("Select equipment to see it here") with the UR §12 icon pattern [UR §12 already proposes the empty pattern]. Explore's "Site → node → rack → equipment" uses arrows where the app's separator is "›" (`PlaceSep`). Changes' "Proposals stay separate from installed infrastructure" is a doctrine line, not help; in Installed say "Drafts and recorded plans", in a plan "<count> changes in <plan>".
- Messages: "Draft deleted." vs "This draft was recorded" (no period) (`App.tsx:289, 302-306`) — one punctuation rule (full stop on sentences).
- The theme switch's tooltip "Follows the system until you choose; the choice is remembered in this browser." (`ThemeSwitch.tsx:31`) is on the group, so it shows only on hovering the gap; fine as is, or move to the docs.
- Env badge text "DEV"/"TEST" with `title` only (`EnvironmentBadge.tsx:24`); keep, and add it to the page title (F7).

**S6. Hebrew and names (new, low).**
- `.name-cut` forces `text-align: left` (`theme.css:537-544`): a short Hebrew name in a wide cell sits on the left edge while it reads right-to-left. Acceptable for column alignment in an LTR app; leave unless the owner wants `text-align: start` behaviour.
- `<html lang="en">` with Hebrew names: screen readers will read Hebrew names with an English voice. `Name` could set `lang="he"` when `nameDir(text) === 'rtl'` (`shared/ui/nameDir.ts:10-16` already detects it). S · low.
- `nameDir` treats Arabic as RTL too (range U+0590–08FF) — good; no change.

**S7. Hit targets that are fine (for the record).** Rail buttons 38×38 (`styles.css:170-179`), dock × 28×28 (`frame.css:78-91`), segments 26px (`theme.css:409-417`), chips 22px are not targets, rail badge is `aria-hidden` (`App.tsx:427`). Inline error-toast close uses `.icon-button` with a 16px icon — its box size was not checked here.

**S8. Form controls styled in three places (low).** `theme.css:309-324` styles `select`, `input[type=text|number]` only; `textarea` and `input[type=search]` get their borders and focus from feature CSS (`inventory.css` `.inv-search`, `details.css`, `changes.css`), so focus treatment differs per screen. Move `textarea` and `[type=search]` into the shared rule. S · low.

### Gaps
- Exact rendered sizes of `.icon-button` and of crumb links could not be measured without running the app.
- Whether any screen reader in use (NVDA/JAWS/VoiceOver) double-reads `bdi title` was not tested; the claim rests on how `title` maps to the accessible description in general.

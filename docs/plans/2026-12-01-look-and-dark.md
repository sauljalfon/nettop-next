# One look and a dark theme (A2): implementation plan

> **For agentic workers:** the process is in [way-of-work.md](../way-of-work.md). A Sonnet subagent implements one task at a time, test first, and never commits. Opus reviews each task.

**Goal:** the second half of D52 and of [roadmap.md, "Queue after switch models", A](../roadmap.md) ("One look on every page", "A dark theme"), as in [the frame and look demo](../history/demos/frame-and-look-demo.html). Its token sheet (the `:root, [data-theme="light"]` and `[data-theme="dark"]` blocks, lines 36–106) and its Look page are **the reference for every value**. [The look research](../history/look-details-research-2026-11-26.md) gives the reasons.

**Two parts, each deployed on its own** (the owner, 2026-12-01: A2a first, then A2b):
- **A2a, tasks 1–4: fonts, colours and the dark theme.** This is what the owner sees.
- **A2b, tasks 5–7: the spacing and corner-radius scales.** This is mostly cleanliness. Small spacing shifts are hard to notice.

**Not in A2:**
- **Network colours** stay as they are. Stored colours per network, the "too close" warning and the new default sequence are item C (D53). Re-colouring existing networks would touch D27.
- **Layouts** stay as they are (D43, D49, D50, D52).
- **The trace** is item B.

**Tech stack:** CSS custom properties in `frontend/src/shared/theme.css` (the only file that may hold colours, fonts and sizes, D33), guarded by `theme.test.ts`; React and TypeScript; Vitest; Playwright on lanes (`npm run test:e2e:remote`).

## Decisions (the owner's answers, 2026-12-01)

1. **Drop the 26px title size** (`--t-2xl`, used once) **⚑ touches D33**. One page title size, 20px, as A1's `PageHead` already uses. The research's 25 non-jack uses of 11px become 12px; 11px stays for jack numbers only. **Yes.**
2. **Fonts: keep the `@fontsource` Plex files.** The research suggested shipping IBM's own files for the optional slashed zero, but it also recommends leaving the slashed zero **off**, so nothing visible needs them. Swapping later is one task. **Yes, keep them.**
3. **Printed and exported output stays light** in the dark theme: PNG and PDF of the trace, labels and print sheets. Paper is light. **Yes.**

## Global constraints

- Feature CSS uses only `var(--…)`. `theme.test.ts` gets stricter as each task lands and never looser.
- Names stay `<Name>` pieces. Nothing about behaviour, data or the API changes; no migration.
- Each task leaves the app looking right in light. Only Task 3 turns the dark theme on.
- Specs import from `e2e/fixtures.ts`. Specs that assert pixel sizes may move by a few pixels; adjust the number, never the intent, and say so in the report.
- Do not commit.

## Review focus

- Every view at 1536×864 and 1920×1080, light and dark, dock open and closed, long Hebrew names. This is the screenshot spec of A1's Task 5, kept as `e2e/look.screens.spec.ts`, opt-in like the scale spec.
- Contrast in dark: text, muted text, field borders, focus rings, the route and the highlight on paper and on steel. Use the demo's Look page "Checks" table as the list.
- Steel in dark keeps its frame: a darker well with a lit rim (`--hw-well`, `--hw-rim`).
- No flash of the wrong theme on load. Exports are light in the dark theme.

---

## A2a: fonts, colours, dark theme

### Task 1: the type scale

**Files:** `shared/theme.css`, `shared/theme.test.ts`, and the feature CSS that uses `--t-2xl`, `--t-min` outside the jacks, or `font-weight` 650 or 700.

**What changes:**
- Add the role tokens from the demo, `--type-page` … `--type-hw`, and their letter-spacings `--ls-*` (demo lines 114–126; research §3.1).
- `PageHead`, the dock's panel heading, chips, labels, the breadcrumb and table text use the roles. Every other `font-size: var(--t-*)` stays as it is: the sizes 12/13/14/16/20 are already the scale.
- `--t-2xl` goes (decision 1). `--t-min` is renamed `--t-jack`, and its only uses are jack numbers: `clamp(11px, var(--j) * 0.32, 16px)` on fitted faces, `--t-jack` elsewhere. The 25 other uses become `--t-xs`.
- `font-weight` takes only 400, 500 or 600 (700 and 650 render as 600 today).

**Step 1: failing tests.**
- `theme.test.ts`: no `--t-2xl` or `--t-min` anywhere; no `font-weight` other than 400, 500 or 600 in any CSS; the role tokens exist with the demo's values.
- Browser test `D52-15`: the page title is 20px on every page (D52-04 already checks one size; add the value). Jack numbers on a fitted 56px jack are at most 16px.

**Steps 2–4:** see them fail on the remote, implement, then run `npm test`, typecheck, build, format:check and the whole suite on the remote.

### Task 2: semantic colour tokens (light only)

**Files:** `shared/theme.css`, `shared/theme.test.ts`, every feature CSS file (mechanical), `map/networkColors.ts` only if it reads a renamed token.

**What changes:**
- Replace today's names with the demo's semantic set:
  - the neutral scale `--g1`…`--g12`;
  - `--surface*`, `--border*`, `--text*`;
  - `--on-ink`, `--focus`;
  - the steel scale `--steel-0`…`--steel-8`, plus `--hw-well` and `--hw-rim`;
  - the state triples: `--route*`, `--highlight*`, `--warn-text`, `--danger*`, `--proposed*`, `--success*`;
  - `--shadow-1..3`.
- Light values come from the demo's light block. Old names are removed, not aliased, so nothing can keep using them.
- **The mapping is a table in the task prompt** (for example `--floor` → `--surface-page`, `--paper` → `--surface`, `--paper-sunk` → `--surface-sunk`, `--rule` → `--border`, `--rule-soft` → `--border-subtle`, `--ink-soft` → `--text-muted`). Where one old token served two jobs, the implementer chooses by the rule's job and lists each choice:
  - `--ink` as text becomes `--text`; as a primary fill it becomes `--g12` with `--on-ink` text.
  - `--amber` as an outline becomes `--highlight-edge`; as a fill it becomes `--highlight`.
- The research's corrected values come in with the names: route `#0b8272`, the amber edge, one warning text colour (replacing `--amber-ink`, `--env-ink` and `--warn-ink`), and the steel greys folded into one scale.
- Disabled controls are drawn with colours, never `opacity` (research §5.4).

**Step 1: failing tests.**
- `theme.test.ts`: the new token table (light values); none of the old names anywhere in `src/`; no `opacity` on a `:disabled` rule.
- A Vitest contrast check over the light tokens. This is the demo's "Checks" list: text, muted and faint on surface and on page; field border at 3:1; white on route at 4.5:1; the highlight edge at 3:1. Compute the ratios with the WCAG formula, in a small pure helper `shared/contrast.ts`.

**Steps 2–4:** as above. Then take screenshots of every view in light and compare them with A1's (`scratchpad/a1/`). The only differences should be the corrected values.

### Task 3: the dark theme

**Files:** `shared/theme.css` (the `[data-theme="dark"]` block, demo lines 70–93, with every alias declared again as the research §4.6 warns), `index.html` (the theme is set before the first paint), a new `shared/theme.ts` (pure: `initialTheme(stored, systemDark)`, `storeTheme`), a `ThemeSwitch` in the header (`app/App.tsx` wiring only; the component in `features/frame/`), the exports (`map/exportRoute.ts`, `inventory/exportLabels.ts`, `physical/exportSheet.ts`), and React Flow's background and controls in `map/` and `physical/` if they use fixed colours.

**What changes:**
- **Light | Dark** in the header after Installed | Plan: a `.seg` with a sun and a moon, `aria-label` "Theme", and the title "Follows the system until you choose; the choice is remembered in this browser."
- On load, the stored choice (`localStorage` `nettop-theme`, read and written in try/catch) wins, otherwise `prefers-color-scheme`. Until a choice is made, it follows the system live. `color-scheme` is set per theme, so form controls and scrollbars follow.
- In dark, the steel sits in a darker well with a lit rim, as in the demo.
- Network colours and the white jack numbers do not change.
- **Exports stay light** (decision 3): the capture root gets `data-theme="light"`, so the tokens resolve to light inside it.

**Step 1: failing tests.**
- Vitest `theme.test.ts` (the TS helper): stored wins, then the system, and junk values are ignored.
- `theme.test.ts` (CSS): every token in the light block is redefined in the dark block; the dark block passes the same contrast checks.
- Browser test `D52-16`:
  - the switch sets `data-theme` and survives a reload;
  - with the system dark and no choice, the app opens dark;
  - no flash: the first paint already has the attribute, so `data-theme` is checked in `page.evaluate` at `domcontentloaded`;
  - in dark, a rack, an equipment page with a jack and its path card, the tree and Inventory have no text under 4.5:1. Sample computed colours of named elements against their backgrounds.
- `D52-17`: a PNG export in dark is light. Check the captured root's computed background.

**Steps 2–4:** as above. Then take screenshots of every view in dark.

### Task 4 (Opus): review in light and dark, the docs

- Screenshots at 1536×864 and 1920×1080, light and dark, dock open and closed, long Hebrew names.
- A contrast spot check against the demo's Checks table.
- **Docs:**
  - `status.md`;
  - `ui-spec.md` §1 (Character: the dark theme) and §2 (the header's Light | Dark);
  - `acceptance-tests.md` (D52-15…17);
  - `decisions.md` (D52's note: 26px leaves the scale, **⚑ D33** amended);
  - `CLAUDE.md` (theme.css tokens: the role and colour names, `shared/theme.ts`, `ThemeSwitch`).

---

## A2b: spacing and radius scales

**The scales** (from the demo, already in A2a's `theme.css`):
- spacing `--s-1`…`--s-7` = 2, 4, 8, 12, 16, 24, 32px;
- radius `--r-hw` 2, `--r-sm` 4, `--r-md` 6, `--r-lg` 8, `--r-xl` 12, `--r-pill` 999px (research §5.2).

Today feature CSS has **574** raw pixel `padding`/`margin`/`gap` values and **100** raw radii.

**The rule** `theme.test.ts` will enforce: in feature CSS, `padding`, `margin`, `gap`, `row-gap`, `column-gap`, `inset` and `border-radius` take only `var(--s-*)`, `var(--r-*)`, 0, `auto` or `calc()` of tokens. Hardware geometry is exempt with a marked block (`/* hardware geometry */ … /* end */`, like today's `fixed-colors`): jack sizes, rack units, rails, the HDF grid. Each value goes to the nearest step; where it lands halfway, it goes down. A nested radius is the outer radius minus the padding, never under 2px.

### Task 5: shared and frame
**Files:** `app/styles.css`, `features/frame/`, `shared/` classes, `features/inspector/`, `features/details/` and `features/networks/`. The test's allowlist starts with every feature file, and each task removes its files from it.

### Task 6: physical, paths, patching
**Files:** `features/physical/physical.css` (the largest, 1,725 lines), `features/paths/` and `features/patching/`.

### Task 7: map, trace, inventory, planning, models, then the review
**Files:** the rest. Once the allowlist is empty, Opus takes the screenshots in light and dark, and updates the docs (`status.md`, `CLAUDE.md`).

For each task, Step 1 is the test with that task's files taken off the allowlist, failing. Then the conversion, then the whole suite. Spacing-sensitive specs may move a few pixels; the report lists each one.

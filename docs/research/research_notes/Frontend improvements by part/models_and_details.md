# Switch models and details/history: frontend improvements (research notes, 2026-12-06)

Scope: `frontend/src/features/models/*`, `frontend/src/features/details/*`, and their entry points (`planning/LibraryItems.tsx`, `physical/PhysicalExplorer.tsx` ⋯ menu, `physical/EquipmentPage.tsx`, `inventory/InventoryPage.tsx` Set model, `app/App.tsx` HistoryTab). Read-only review. Items already in earlier research are marked **already in the review** (docs/history/design-review-2026-11-25.md §6, roadmap backlog "Never lose typing"). Items that would reopen a decision are marked **needs the owner (Dxx)**.

## Improvement list, big to small (the objective)

### Takeaway
The biggest real gaps are not polish: (1) **port-level direct fixes are invisible in the UI** (Set model writes up to ~96 port changes per switch that no screen ever shows, while the dialog says each change goes to "the History of the switch"); (2) **Edit port details offers Connector and Speed as closed selects, contradicting D23** ("connector and speed are free text with suggestions"), while the model editor correctly uses free text with a datalist; (3) **the Switch models page silently discards a half-edited model** when another model, + New model or Back is clicked. After those: usage counts and Duplicate in the model library, row-level errors and a preview that shows invalid rows, grouped history entries, and a set of wording/consistency fixes.

### Cited Findings (code evidence)
- HistoryTab fetches only `getChangeLog('equipment', id)` and recorded plans; its own comment says "Its ports' fixes are not listed here" — `features/details/HistoryTab.tsx:16-28`. `getChangeLog` has no other caller in the frontend (grep: only `HistoryTab.tsx:25`). Port fixes are stored per endpoint (`backend/internal/persistence/fix.go:77`, `entity_kind`), so `endpoint` rows are never displayed anywhere.
- Set model sends port fixes (name, portType/connector/speed, portGroup) with kind `endpoint` — `features/models/model.ts:321-388` (setModelPlan, `fix: FixInput = { kind: 'endpoint', … }`) — yet the dialog says "Each change is written to the History of the switch it changes" — `features/models/SetModelDialog.tsx:250-254`.
- D23: "connector and speed are free text with suggestions" — `docs/decisions.md:43`. Port details declare both as `kind: 'select'` with fixed lists — `features/details/model.ts:115-122` (`CONNECTORS` 7 values, `SPEEDS` 8 values, lines 59-77); DetailsEditor renders selects — `DetailsEditor.tsx:131-142`. The model editor uses `<input list=…>` datalists for the same fields — `features/models/ModelEditor.tsx:216-234, 254-263`. So a model can define connector "QSFP28" but a person cannot type it in Edit port details (only keep it if already saved, via `optionsFor` `model.ts:216-223`).
- ModelsPage remounts the editor with `key={chosen.id}` (`ModelsPage.tsx:164-166`) and `choose()` just sets the choice (`ModelsPage.tsx:60-63`); Back is `onBack` (`ModelsPage.tsx:68`). ModelEditor keeps its state locally (`ModelEditor.tsx:61-66`) with no dirty check.
- The model list shows name, manufacturer, height, port count only (`ModelsPage.tsx:81-97`); no usage count, search or duplicate. `renameTargets` (switches whose Model detail equals a name, case-insensitive) already exists — `model.ts:173-183`.
- Delete confirm says only "Switches added from it keep their ports." — `ModelEditor.tsx:312-315`.
- Model validation returns the **first** error as one form-level string — `model.ts:35-63`, `planning/portGroups.ts:47-94` ("Port group 2: Names must contain {n} once."); shown once under the preview — `ModelEditor.tsx:284-288`.
- The preview skips any invalid row silently — `models/previewFace.ts:19-20` ("a row that is not valid yet is left out").
- New model starts with a demo row `24 × Gi1/0/{n}` copper RJ45 1G — `ModelEditor.tsx:17-27`; groups cannot be reordered (only add/remove, `ModelEditor.tsx:236-271`); the total line says "N ports in G groups · names must contain {n} once" without the 96-port / 8-group limits (`ModelEditor.tsx:272-275`, limits in `portGroups.ts:4-5`).
- Number inputs use `type="number"` (Height, Count, From) — `ModelEditor.tsx:142-153, 173-200`. Examples live in placeholders (`e.g. C9300-48P`, `Gi1/0/{n}`, `RJ45`, `1G`) — `ModelEditor.tsx:125, 137, 188, 222, 232`; note field placeholder "e.g. Asset audit" — `DetailsEditor.tsx:171`.
- No save confirmation in the model editor: `onSaved` only re-selects and maybe shows the rename offer — `ModelsPage.tsx:170-180`.
- Rename offer in a plan says "Update them from Installed." with no way to act — `ModelsPage.tsx:120-122`.
- Set model's Apply button is just "Apply" — `SetModelDialog.tsx:264-272`; options show name and port count but not manufacturer — `SetModelDialog.tsx:164-176`; with many switches, lines are shown only for the first — `SetModelDialog.tsx:204-209`, `setModelMany.ts:84`; >500 fixes is refused — `setModelMany.ts:13, 103`, `SetModelDialog.tsx:105-106`.
- Titles are joined strings: `who = \`${equipment.name} · ${endpoint.label}\`` — `PortDetails.tsx:47, 65`; `Fix details of ${equipment.name}` — `EquipmentDetails.tsx:52-56`; DetailsEditor renders `title` as plain text — `DetailsEditor.tsx:112-114`. CLAUDE.md: "Never join names into one string for display."
- Select option text is the raw value (`'active'`, `'copper'`, `'faulty'`) unless `optionLabel` is set; only rack-item type has one — `details/model.ts:85-90, 117-120`, `DetailsEditor.tsx:137-141`; no `text-transform: capitalize` in details/editing CSS (grep). The model editor shows "Copper"/"Fiber" — `ModelEditor.tsx:211-213`.
- "Not set" is written three ways: "—" in the read-only list (`DetailsEditor.tsx:44`), "(empty)" in history (`details/model.ts:287`), "empty" in Set model lines (`models/model.ts:235`).
- History items: each changed field is its own `<li>` with time, field, del→ins and note — `HistoryTab.tsx:43-60`; recorded plans in a second list — `HistoryTab.tsx:64-86` (two lists: **already in the review** §6 item 4). `ChangeLogEntry` has no user and no request/batch id — `shared/types.ts:87-96`; rows of one fix are written in one transaction with `at DEFAULT now()` — `backend/migrations/007_record_installed.sql:34-43`, `persistence/fix.go:77-79`.
- Edit details' mode-none message has no action: "Details of installed equipment are fixed on Installed, without a plan." — `EquipmentDetails.tsx:89-101`; "Port details are fixed on Installed; they never change topology." — `PortDetails.tsx:95-99`.
- Escape closes Edit details without asking; server error is one line under the form — **already in the review** (§6 items 1, 2; roadmap backlog "Never lose typing").
- The library's switch entries show `1U · 24 + 4 ports (28)` — `planning/LibraryItems.tsx:33-34`; no filter over models (`LibraryItems.tsx:180-187`).

### Inferences — the list
Effort S/M/L; impact H/M/L.

**A. Big**
1. **Show port fixes in History (H, M).** Today a Set model on 48 ports or a port rename leaves no visible trace. Change: HistoryTab also lists the switch's ports' fixes, each line prefixed with the port name as its own piece (`Gi1/0/3 · Speed: (empty) → 1G`). Needs either N per-endpoint `GET /api/change-log` calls (up to 96, acceptable once but wasteful) or a backend filter "this equipment and its endpoints" (preferred; backend + openapi change). Also give the jack card a small "History" link for one port. Fix the Set model hint text either way. Why: NetBox/Jira show every recorded change on the object it belongs to ([NetBox change logging](https://netboxlabs.com/docs/netbox/en/stable/features/change-logging/); [Jira change history](https://confluence.atlassian.com/display/JIRA062/Viewing+an+Issue%27s+Change+History)); D17 says each changed field is written to the change log, which is only useful if it can be read.
2. **Connector and Speed as free text with suggestions in Edit port details (H, S).** Make them `text` inputs with the same datalists the model editor uses (one shared `<datalist>` source), keeping `mono`. Brings the UI back in line with D23 (no owner needed: it restores the decision). Also makes Inventory bulk port edit consistent if it reuses PORT_FIELDS (check `inventory/bulkEdit.ts`).
3. **Do not lose a half-edited model (H, S).** Track dirty state in ModelEditor (compare with `modelRows(model)`/name/maker/height); on choosing another model, + New model or ← Back, ask inline "Discard changes to C9300-48P? [Discard] [Keep editing]". Same pattern as the review's Edit details item (**already in the review** for Edit details; new for the models page, where far more is typed: a group table).
4. **Group a fix's rows into one history entry (M, M).** Rows written in one transaction share `at` and note (inference from `DEFAULT now()` in one tx; verify). Show one entry per (at, note): "Set model C9300-48P · 50 changes" collapsed, expand to the field lines; a single-field fix stays one line. Why: NetBox ties all records of one request with a shared request ID so related changes can be read together ([NetBox ObjectChange](https://netboxlabs.com/docs/netbox/en/stable/models/core/objectchange/)). A request id column would make it exact (backend; optional).
5. **Usage count in the model library (M, S).** In the list and in the editor head: "Used by 12 switches" (Installed, from `renameTargets(installed.equipment, m.name)`), with a link to Inventory filtered on Model. Delete confirm says "12 switches say C9300-48P; they keep their ports and their Model detail." Why: deleting or renaming library data should say what it touches (NN/g confirmation guidance, already cited in the review); D51 keeps copy semantics, so this is information only.
6. **Duplicate model (M, S).** "Duplicate" on a model opens the editor as new with "<name> copy" and the same groups. Series of the same family differ in counts (24P vs 48P, uplink module); NetBox/Nautobot device types are also edited per type with the same template structure ([NetBox device type](https://netboxlabs.com/docs/netbox/en/stable/models/dcim/devicetype/)).
7. **Import from the community device-type library (L, M) — needs the owner (D51: "the models are made entirely in the app").** The library is CC0 YAML by manufacturer with explicit `interfaces: [{name, type, mgmt_only}]` ([devicetype-library](https://github.com/netbox-community/devicetype-library)). An import would map `type` slugs to copper/fiber + connector + speed and compress runs of names into `{n}` groups; mgmt-only ports and >8 groups would need rules. A cheaper, owner-neutral step: **export/import our own models as JSON** (test server → production when the cluster starts empty, D16/D26). Effort S–M.

**B. Model editor**
8. **Errors on the row and field (M, S).** Have `checkGroups`/`modelFromRows` return `{row, field, message}`; mark that input `aria-invalid` with the message under the table row, keep a summary line at the bottom. Why: GOV.UK — an error message beside each field plus a summary ([GOV.UK validation](https://design-system.service.gov.uk/patterns/validation/)); NN/g — errors next to the field reduce memory load and validate when the user leaves the field ([NN/g form errors](https://www.nngroup.com/articles/errors-forms-design-guidelines/)). Already in the review for Edit details only.
9. **Preview shows invalid rows instead of hiding them (M, S).** Draw a dashed empty bank "Group 2: names need {n}" in place of a skipped row (`previewFace.ts:20`), so the faceplate never silently has fewer ports than the table.
10. **Limits in the total line (L-M, S).** "28 of 96 ports · 2 of 8 groups"; turn amber before the limit is hit rather than only refusing on save.
11. **Reorder groups (M, S).** ↑/↓ buttons per row (order = position on the face; D24 stores order). Today a wrong order means deleting and retyping rows.
12. **A new model starts blank or from a choice, not from the demo's 24×Gi1/0/{n} (L, S).** Pre-filled values get saved unchecked; offer quick-start buttons ("24 + 4 uplinks", "48 + 4") or blank. GOV.UK guidance on placeholders/examples applies in spirit.
13. **`inputmode="numeric"` instead of `type="number"` for Count, From, Height (L, S).** Avoid accidental wheel increments ([GOV.UK text input](https://design-system.service.gov.uk/components/text-input/)).
14. **Examples as hints, not placeholders (L, S).** Under the Names column: "Use {n} for the number, e.g. Gi1/0/{n}". Placeholders vanish on typing and are not read by all screen readers ([GOV.UK text input](https://design-system.service.gov.uk/components/text-input/)).
15. **Rename the column "From" to "First number" (L, S)**; it means the number the first name gets (`portGroups.ts:12`).
16. **"Saved." status after Save model (M, S)** in a `role="status"` region; Save model disabled or labelled "No changes" when nothing changed.
17. **Model name uniqueness before save (L, S):** compare with the loaded list (case-insensitive) and show the 409 message under Model name (today it is the general line, `ModelEditor.tsx:94-95`).
18. **Rename offer in a plan gives a way to act (L, S):** "Update them from Installed" → a link that opens Inventory (Installed) filtered on Model = old name with Set model available, or keep the offer until dismissed.

**C. Set model**
19. **Button says what it does (M, S):** "Set model on 3 switches" / "Apply 50 changes" instead of "Apply" (NN/g: name buttons by outcome, cited in the review).
20. **Models that fit first, with manufacturer (L, S):** sort enabled options before disabled ones, show `Cisco · C9300-48P · 52 ports`, and a line "3 of 14 models fit this switch".
21. **Per-switch lines for many switches (L, M):** a "Show each switch" toggle when they differ (Left as typed already prefixes names).
22. **Overwrite what differs — needs the owner (D51: fills only empty).** An opt-in "Also replace the 4 values left as typed" would save hand fixing after a wrong earlier entry; D51 explicitly fills only empty values.
23. **Over 500 changes (L, S):** say which switches to deselect ("about 9 switches fit in one request") instead of only "Select fewer switches".
24. **Focus the Model select on open (L, S)** so keyboard users choose at once.

**D. Details editing**
25. **Never lose typing; errors by field; IP parsed in the browser; "Save 2 changes" with changed marks — already in the review** (§6 items 1–3).
26. **Serial number duplicate warning before save (M, S):** D23 makes serials unique among filled values; check the snapshot as you type (on blur) and say "Already on EDGE-12" with a link. Inventory Problems already flags missing serials (D38).
27. **Suggestions for Manufacturer and Model (M, S):** datalist from the library's model names and manufacturers plus values in use, so "C9300-48P" and "c9300 48p" do not drift (rename matching is case-insensitive but not whitespace/hyphen tolerant, `model.ts:170-171`). Optionally "This matches the model C9300-48P · Set model…" when a switch's typed Model equals a library model.
28. **Option labels in words (L, S):** `Active`, `Copper`, `Faulty` via `optionLabel` as the rack-item type already does; same words as the model editor and Inventory.
29. **Titles as name pieces (L, S):** `Fix details of <Name>` and `<Name> · <port>` as pieces (CLAUDE.md rule; Hebrew names) — `PortDetails.tsx:47`, `EquipmentDetails.tsx:52-56`.
30. **Mode-none message with an action (L, S):** "Details of installed equipment are fixed on Installed. [Switch to Installed]".
31. **Toast names the fields (L, S):** "Fixed EDGE-17: Serial number, IP address" instead of "2 fields" (`EquipmentDetails.tsx:74-76`, `PortDetails.tsx:77-79`).

**E. History readability**
32. **One timeline — already in the review** (§6 item 4).
33. **What a recorded plan did to this equipment (M, M):** "Added in", "Moved in", "Removed in" from `plan_objects`, and the plan's name as a link to its read-only view if one is reachable.
34. **Long values (L, S):** a Description change shows both full texts; clamp to two lines with "Show all", or a word diff.
35. **Relative time with exact time on hover (L, S):** "3 days ago" + `title` with the full date; keep the absolute date for entries older than a week. (Principle; Jira lists exact times, see Gaps.)
36. **One word for "not set" (L, S):** use "—" (or "empty") everywhere: DetailList, history, Set model.
37. **Who — not before M7.** Change-log rows carry no user (status.md "Known limits"; roadmap M7 audit trail). When M7 lands, store the user name as text too, as NetBox keeps `user_name` so records stay readable after the account is deleted ([NetBox ObjectChange](https://netboxlabs.com/docs/netbox/en/stable/models/core/objectchange/)).

**F. Library entry points and tiny details**
38. **Filter in the Add tab's switch list (M, S)** once there are more than ~10 models (type to filter by name/manufacturer).
39. **Library line wording (L, S):** `1U · 24 + 4 ports (28)` → `1U · 28 ports (24 + 4)`, total first.
40. **Enter in a group row (L, S):** Enter in any model field submits Save model (form submit); acceptable, but Enter in the last row's Speed could add a row instead — or leave and document; low priority.
41. **Set model from the equipment page when Model text matches no library model (L, S):** a quiet "Model not in the library · Make a model from this switch" that pre-fills the editor from the switch's ports (inverse of Set model). Possibly needs the owner (D51 scope), small.

### Gaps
- I did not run the app (no servers/Playwright per the constraints); visual issues (e.g. how a 96-port preview fits, how long option texts render) are unverified.
- Whether every row of one fix gets the identical `at` relies on PostgreSQL `now()` being the transaction start time and the fix being one transaction (`fix.go` comment line 31 "all with the same note" suggests one tx); not tested here.
- Whether a read-only view of a recorded plan is reachable from the UI to link to (item 33) was not checked.
- `inventory/bulkEdit.ts` was not read in full; whether it reuses `PORT_FIELDS` selects (and so also violates D23 for connector/speed) needs a check.

## How comparable tools model device types and ports (NetBox, devicetype-library, Nautobot, Device42, dcTrack)

### Takeaway
All of them separate a **type/template** (manufacturer, model, height, component templates) from the **device**, and copy components at creation without retroactive change — exactly D51's "a switch copies its model". Worth borrowing: usage awareness, duplicate/series, a model↔device link, export/import of models, and (owner's call) importing from the CC0 community library. Position-based naming (`{module}`, `{vc_position}`) is the analogue of our `{n}`.

### Cited Findings
- NetBox device type fields: Manufacturer, Model ("Must be unique to the manufacturer"), Slug, Default Platform, Part Number, Height (0 for non-rack), Is Full Depth, Parent/Child, Airflow, Cooling, Weight, End of Life, Front & Rear Images — [NetBox, Device Types](https://netboxlabs.com/docs/netbox/en/stable/models/dcim/devicetype/).
- NetBox: "Each device will automatically inherit the components (such as interfaces) of its device type at the time of creation"; "changes made to a device type will not apply to instances of that device type retroactively" — [NetBox, Device Types](https://netboxlabs.com/docs/netbox/en/stable/models/dcim/devicetype/).
- NetBox template names may use `{vc_position}` (with fallback `{vc_position:1}`) — [NetBox, Device Types](https://netboxlabs.com/docs/netbox/en/stable/models/dcim/devicetype/); module types use `{module}`: "`Gi{module}/0/[1-48]`" becomes `Gi3/0/[1-48]` in bay 3; module types can have optional profiles with user-defined attributes — [NetBox, Module Types](https://netboxlabs.com/docs/netbox/en/stable/models/dcim/moduletype/).
- Interface template: "A template for a network interface that will be created on all instantiations of the parent device type" — [NetBox, Interface Template](https://netboxlabs.com/docs/netbox/en/stable/models/dcim/interfacetemplate/).
- devicetype-library: "a collection of community-sourced DeviceType definitions for import to NetBox", YAML "arranged by manufacturer", CC0-1.0; required device-type fields `manufacturer, model, slug, u_height, is_full_depth`; interfaces have `name`, `label`, `type`, `mgmt_only`, optional `poe_mode`/`poe_type`; a community script (Device-Type-Library-Import) imports selectively with duplicate checks; CI validates against a schema on every PR — [netbox-community/devicetype-library](https://github.com/netbox-community/devicetype-library).
- Nautobot: device types carry component templates (interfaces, front/rear ports, bays…); "changes made to a device type will not apply to instances of that device type retroactively", deliberately, because automatic propagation "could misrepresent what's actually deployed"; components of existing devices can be edited individually — [Nautobot, Device Types](https://docs.nautobot.com/projects/core/en/stable/user-guide/core-data-model/dcim/devicetype/).
- Device42 hardware models: direct ports defined on the model, bulk port creation, an "Add Ports When Creating Device" option; ports must be mapped on the model layout to appear on the device layout; Excel import of hardware models; changing a device's model by import uses a `new_hardware` column; duplicate models can be merged (not when U sizes differ) — [Device42, hardware models templates](https://docs.device42.com/infrastructure-management/devices/hardware-models-templates/), [Device42 support: change hardware model by import](https://support.device42.com/support/solutions/articles/50000012395-change-the-hardware-model-for-device-by-import), [Device42 support: add ports](https://support.device42.com/support/solutions/articles/50000012469-how-to-add-ports-to-devices).

### Inferences
- D51 matches industry practice (copy at creation, no retroactive change); Set model is our "re-apply type to existing device", which NetBox/Nautobot lack natively — a strength to keep.
- Our model has no Part Number, Full Depth, Airflow or images; Full depth matters only if rack occupancy ever counts the rear (topology; out of this scope). Part number is a cheap optional field if the owner wants it (needs the owner, D51 lists the fields).
- Device42's "merge duplicates" is a hint that model libraries drift into near-duplicates; usage counts + duplicate + name suggestions (items 5, 6, 27) prevent that at our size.
- The community library's explicit per-port names would map to our `{n}` groups only by run detection; import is L effort and needs the owner (D51).

### Gaps
- No official current NetBox page confirmed the `[1-48]` bracket range syntax for interface bulk creation (search found only an old fork commit and forum posts); our `{n}` + Count + From is the equivalent and needs no change.
- Sunbird dcTrack's model library was not researched (no public primary doc fetched).
- Nautobot's Git-repository import of device types was not confirmed from the fetched page.

## Form and edit best practice for dense technical fields

### Takeaway
Validate on leaving a field or on submit (not while typing), put each error next to its field plus a summary, keep what was typed, avoid `type="number"` and placeholder-as-hint. The project already has Escape/focus return and `role="alert"`; the gaps are field-level errors (details and model editor), unsaved-change protection (details already proposed; models page new), and the D23 free-text mismatch.

### Cited Findings
- GOV.UK: validate on submit by default; "avoid validating the information in a field before the user has finished entering it"; show an Error summary at the top and move focus to it, and an error message beside each field; redisplay what the user typed; server-side validation is always required — [GOV.UK, Validation](https://design-system.service.gov.uk/patterns/validation/).
- GOV.UK: "Do not use `<input type="number">` unless your user research shows that there's a need for it" (risk of accidental incrementing), use `inputmode="numeric"`; do not use placeholders for hints or examples (they vanish and are not read by all screen readers); hint text one short sentence — [GOV.UK, Text input](https://design-system.service.gov.uk/components/text-input/).
- NN/g: show an indicator near the field as soon as the user has finished the field; keep messages next to the fields; colour plus icon; a summary helps but "shouldn't be used as the only form of error indication"; avoid premature validation — [NN/g, Error-message guidelines for forms](https://www.nngroup.com/articles/errors-forms-design-guidelines/).
- Unsaved changes and outcome-named buttons are already cited in docs/history/design-review-2026-11-25.md §6 (NN/g heuristic 3 and confirmation dialogs).

### Inferences
- The model editor (a table of up to 8 rows × 6 inputs) benefits most from row-level errors; a one-line "Port group 2: …" forces the reader to count rows.
- Live checks that are cheap and certain (IP parse, serial duplicate, `{n}` present) fit NN/g's "on leaving the field"; server refusals keep landing next to the field when the message names it.

### Gaps
- Atlassian's form guidelines were not fetched; GOV.UK and NN/g cover the same points.

## Audit/history presentation (NetBox, Jira, GitHub)

### Takeaway
Good change logs record who, when, what (old→new) and why, tie the records of one action together, and show them on the object. Ours has when, field, old→new and an optional why; it lacks grouping per action, port-level entries, and (until M7) who.

### Cited Findings
- NetBox records a serialized copy before and after each create/update/delete; every change from one request shares a UUID so all records of e.g. a bulk edit can be identified; an optional note up to 200 characters is in create, edit, delete and bulk forms; global Change Log, REST endpoint and CSV export — [NetBox, Change Logging](https://netboxlabs.com/docs/netbox/en/stable/features/change-logging/).
- NetBox ObjectChange fields: time, user plus a static `user_name` "so that change records remain readable even after the user account is deleted", request ID, action, changed object, message, pre/post data; "The diff displayed in the UI is computed from these snapshots" — [NetBox, ObjectChange](https://netboxlabs.com/docs/netbox/en/stable/models/core/objectchange/).
- Jira History records for each change "the person who made the change, the time at which the change was made, … the new and old values of the field" — [Atlassian, Viewing an Issue's Change History](https://confluence.atlassian.com/display/JIRA062/Viewing+an+Issue%27s+Change+History); a newer work-item view filters changes by date, user, field and values — [Atlassian Community post](https://community.atlassian.com/forums/App-Central-articles/Compare-Jira-Changes-Side-by-side-Meet-the-New-Work-Item-View/ba-p/3197347) (community source, lower weight).

### Inferences
- Our note ("Why") already matches NetBox's change message; Set model's automatic note "Set model <name>" makes grouping by (at, note) natural.
- A filter by field is overkill at the owner's scale; grouping and port entries come first.

### Gaps
- GitHub's timeline presentation (relative times, grouped events) was not fetched; item 35 rests on general practice, not a cited source.
- NetBox's per-object Changelog tab rendering was not described in the fetched pages.

## Small things: wording, units, placeholders, empty history

### Takeaway
Mostly consistency: one word for "not set", option values in words, totals first, units on numbers, names as pieces, buttons named by outcome.

### Cited Findings
- Code evidence for each is in the first section (items 13–16, 19, 28–31, 35–36, 39). Speed display ("1 G") and tabular numbers were already proposed in docs/history/look-details-research-2026-11-26.md §3.2 (**already in the review**).
- Placeholders vs hints and numeric inputs — [GOV.UK, Text input](https://design-system.service.gov.uk/components/text-input/).

### Inferences
- Empty history: today two empty messages ("No direct fixes yet." / "No recorded plan has changed it."); with one timeline (already proposed) a single "No changes since it was added" reads better.
- "Save fix" vs "Save in plan" and the hints already make direct fix vs plan clear (D17); the weak spot is the mode-none message, which states a rule without an action (item 30), and Set model's "In Installed it applies at once, like Edit details." which is clear.

### Gaps
- None beyond those noted above.

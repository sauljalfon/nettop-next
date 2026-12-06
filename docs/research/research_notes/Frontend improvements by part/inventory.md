# Inventory view (`frontend/src/features/inventory/`): improvements

Research date 2026-12-06. Read-only review of the code at branch `networks-c1` (paths relative to `frontend/src/features/inventory/` unless given), `docs/ui-spec.md` §5, D37/D38 (and D39/D40's amendments to Problems), the design plan `docs/history/plans/2026-10-20-inventory-more.md`, and the earlier research. Items already raised elsewhere are marked **already in the review** (design-review-2026-11-25 §7, ui-research-2026-11-25 §10, roadmap backlog "Inventory at campus size") and are not repeated in detail. Ideas that would change a locked or approved design are marked **needs the owner (Dnn)**. Each item has an ID (INV-xx), so the report can refer to it. Effort: S (under a day), M (1 to 3 days), L (more). Impact: High, Med or Low.

Already in the review (not repeated): Select all N matching (design-review §7.1); freeze the first column (§7.2); a disabled command's reason in words, not in `title` (§7.3); a batch bar that follows the selection (§7.4); page size 50/200/All (§7.5); calmer table: 36px rows, sort arrow only on the sorted column, ink names, right-aligned tabular numbers, 8px dot, Rack min-width (ui-research §10); the global Find anything (backlog); `update_details` lines missing from Changes, so also from the Work list (backlog).

## How do comparable tools' list views work, and what is worth borrowing?

### Takeaway
NetBox and Nautobot treat a list's configuration (columns, column order, sort, page size, filters) as a named, reusable object that persists, and Nautobot marks a saved view that has unsaved changes. Net-Top's saved views store the same things, but there is no update-in-place, no "modified" mark, silent overwrite on the same name, and the columns chosen in Edit columns are lost on reload. Borrow these: an Update/Save as split, the modified mark, a remembered default per list, and persisted column choices. All of them stay in the browser (D38).

### Cited Findings
- NetBox: "Configure" on a list saves the selected columns and sort as personal table preferences that "are applied automatically on subsequent visits". A Page length preference "sets the default number of rows displayed on paginated tables". Named, reusable **Table Configs** are kept apart from the preferences. — [NetBox, User preferences](https://netboxlabs.com/docs/netbox/features/user-preferences/)
- NetBox saves filter combinations under a name. A long query becomes `?filter=my-custom-filter`, "used both within the UI and for API queries". — [NetBox, Search](https://netboxlabs.com/docs/netbox/features/search/)
- NetBox export templates are tied to one object type and appear "under the Export button" on that list. Each can be downloaded or shown in the browser, with a MIME type and file extension. — [NetBox, Export templates](https://netboxlabs.com/docs/netbox/customization/export-templates/)
- Nautobot Saved Views store filters (`filter_params`), rows per page, sort order and visible columns (`table_config`). They offer "Save As New", "Update Current Saved View", "Set As My Default", a global default and "No saved view". A name must be unique per owner and view. A view with unsaved changes has its title in italics. — [Nautobot, Saved Views](https://docs.nautobot.com/projects/core/en/stable/user-guide/platform-functionality/user-interface/savedview/)
- NN/g: facets that show how many items each value holds help users avoid empty results. Batch filtering with Apply suits users who know their criteria, but it gives less continuous feedback. — [NN/g, Applying filters](https://www.nngroup.com/articles/applying-filters/)

### Inferences: improvements (borrowed patterns)

**INV-01. Saved views: Update, Save as, and a "modified" mark.** (M, High)
- *Today:* the Save view… form always asks for a new name (`InventoryPage.tsx:862-910`). `savedViews.save` replaces a view of the same name without warning (`savedViews.ts:102-111`). `activeView` stays highlighted (`aria-current`) after the user changes filters, sort or columns. It is cleared only when another list is clicked (`InventoryPage.tsx:412-416, 437`). So a changed view still looks current, and there is no Rename.
- *Change:* compare `inventorySession.viewOf(name)` with the stored view. When they differ, show the name in italics with "· changed" and offer **Update "X"** and **Save as new…**. Saving under an existing name asks "Replace the view X?". Add Rename… in a ⋯ next to ×. Delete (×) asks first, or offers Undo in the note, because one misclick loses a view today (`InventoryPage.tsx:445-454`).
- *Why:* Nautobot's Update Current / Save As New and italic "unsaved" title (cited). Silent overwrite breaks the "never lose typing" theme in the backlog.

**INV-02. Remember Edit columns (and their order) across reloads.** (S–M, Med)
- *Today:* hidden columns live in `inventorySession` only (`inventorySession.ts:21, 99`). A reload brings back `DEFAULT_HIDDEN` (`columns.ts:186-193`). The order cannot be changed (`Panes.tsx:141-153` is a checkbox list in fixed order).
- *Change:* keep each list's hidden columns in `localStorage`, with the same guarded try/catch as `savedViews.ts:91-99`. Add "Reset to default columns" in the pane. Optionally, ↑/↓ buttons to move a column, so it works by keyboard without drag. The CSV follows the order.
- *Why:* NetBox applies table preferences "automatically on subsequent visits" (cited). This is browser-only, like saved views (D38).

**INV-03. A default view per list.** (S, Med)
- *Today:* clicking a list always resets it to `fresh(list)` (`inventorySession.ts:137-150`). There is no way to land on, for example, "Ports, Connected == No, grouped by Node".
- *Change:* "Open this list with this view" (a star) on a saved view, kept in `localStorage`.
- *Why:* Nautobot's "Set As My Default" (cited).

**INV-04. Clicking a list in the menu should not wipe that list's filters.** (S, High)
- *Today:* `setList` replaces the list's state with `fresh(list)` (`inventorySession.ts:137-150`). Equipment (filtered) → Ports → back to Equipment loses the search, pills, sort, group and selection. The session's own doc says it keeps "each list's query" (`inventorySession.ts:24-28`), but the menu click throws it away.
- *Change:* restore the list's last state. Re-apply only the header network (D37 keeps the Network pill and the header as one choice). Keep the reset for "Open in inventory" and Go to cable (`openPorts`, `openCable`).
- *Why:* NN/g counts comparing and returning as core table tasks ([NN/g, Data tables](https://www.nngroup.com/articles/data-tables/), cited in the design review).

**INV-05. Value counts in the pill picker, faceted by the other filters.** (M, High)
- *Today:* `valueOptions` lists every distinct value of the whole list (`query.ts:137-161`; called with all `rows`, `InventoryPage.tsx:794-797`), with no counts. With Site == Main chosen, the Node pill still offers DR's nodes, which give 0 rows.
- *Change:* compute options over the rows that pass the other pills and the search, and show "Core 01 · 212". Show values with 0 rows dimmed at the end, or under "Not in this result".
- *Why:* NN/g: counts per facet value help users avoid empty results, and batch filtering (Apply, as here) gives less feedback, so counts make up for it (cited).

**INV-06. Search: several words, and an exact or "is empty" form.** (M, Med)
- *Today:* the whole trimmed string is one substring test against every column (`query.ts:72, 80-83`). "EDGE-17 24" finds nothing on Ports, because no single field holds both words.
- *Change:* split on spaces. Each word must match some field (AND). A quoted "…" stays one phrase. Optionally `-word` excludes it.
- *Why:* NetBox lets the user choose "a specific lookup type: exact match, partial match" ([NetBox, Search](https://netboxlabs.com/docs/netbox/features/search/)). Several words with AND is the common reading of a free filter box (inference; no single primary source found).

**INV-07. Export of the selection, not only the listed rows.** (S, Med)
- *Today:* CSV always writes `result.all` (`InventoryPage.tsx:327-339, 693-701`). With 12 rows ticked, the user must filter down to them first.
- *Change:* in the CSV pane, "Listed (N) | Selected (M)", like the Labels pane's sources (`LabelsPane.tsx:163-174`).
- *Why:* consistency with Print labels. NetBox offers more than one export scope on the list's Export button (export templates, cited).

**INV-08. Edit details…: show the rows that change.** (S, Med)
- *Today:* "What changes" lists per field "N of M (the others have it)" (`BulkEditPane.tsx:190-211`), but not which rows.
- *Change:* a "Show the N rows" disclosure with name, old value → new value (first 50, then "and N more").
- *Why:* the same idea as the Set model dialog's What changes / Left as typed (ui-spec §5, D51). The user can check before a 500-row direct fix that cannot be undone (`bulkEdit.ts:24`).

### Gaps
- I could not fetch Linear's or Airtable's own documentation in the budget. The multi-word search and shift-click range selection below rest on general practice and APG, not on those vendors' docs.
- NetBox's own page on list filtering lookups (`__n`, `__ic`, `__empty`) was not fetched. The lookup claim above rests only on the global-search page.

## Data-table best practice for large, dense datasets (windowing, sticky parts, selection, filter UX, ARIA grid vs table, keyboard)

### Takeaway
The table is a native `<table>` that is windowed by spacer rows. Screen readers therefore hear only the drawn rows, and the total row count and each row's position are lost, which APG says to fix with `aria-rowcount`/`aria-rowindex`. Selection lacks the indeterminate header state, range select and an honest label when grouped. Numeric sorting puts blanks among the zeros. Keyboard use means three or more tab stops per row.

### Cited Findings
- When not all rows are in the DOM, set `aria-rowcount` to the total (header rows included) and `aria-rowindex` on every row present. Setting it on some rows only can make screen readers skip rows. — [APG, Grid and table properties](https://www.w3.org/WAI/ARIA/apg/practices/grid-and-table-properties/)
- A grid keeps one tab stop and moves focus with the arrows, Home/End, Page Up/Down (required for data grids) and Ctrl+Home/End. Shift+Space selects the row. In a table, "all focusable elements … are included in the page tab sequence". Use a grid when cells are interactive and a shorter tab sequence helps. — [APG, Grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)
- Carbon: the header checkbox has three states, "check, unchecked, and indeterminate". The batch action bar appears once a row is selected and has Cancel. The search can be persistent at the left of the toolbar. — [Carbon, Data table usage](https://carbondesignsystem.com/components/data-table/usage/)

### Inferences: improvements

**INV-09. Tell assistive tech the real size of the windowed table.** (S, Med)
- *Today:* `InventoryTable.tsx:107-112, 177-220` draws only the visible rows between `aria-hidden` spacer rows. It has no `aria-rowcount` or `aria-rowindex` (none in the file). A screen reader announces "table, 30 rows" for 51,456 ports. The scroll box is a `div` with `tabIndex=0` and `aria-label="Records"` but no role (`InventoryTable.tsx:115-121`). An `aria-label` on a generic element is not reliably announced.
- *Change:* `aria-rowcount={items.length + 1}` on the table and `aria-rowindex={from + i + 2}` on each drawn row, with the header row as 1. `role="region"` on the scroll box.
- *Why:* APG (cited).

**INV-10. Header checkbox: indeterminate, and honest when grouped.** (S, Med)
- *Today:* `checked={allSelected}` only (`InventoryTable.tsx:134-139`): with 3 of 50 selected it shows empty. Its label is "Select all on this page" (`:136`). When grouped it selects every listed record (`pageKeys = result.all`, `InventoryPage.tsx:267`), including the rows of folded groups.
- *Change:* set `indeterminate` when some rows are selected. Label it "Select all N listed" when grouped. Combine this with the review's Select all N matching (already in the review).
- *Why:* Carbon's three states (cited).

**INV-11. Shift-click range selection, and Esc clears the selection.** (S, Med)
- *Today:* only `toggleSelected(key)` exists (`inventorySession.ts:200-201`). Selecting 40 contiguous ports means 40 clicks.
- *Change:* remember the last clicked row's index in `items`. Shift+click (and Shift+Space on a focused checkbox) sets every row between the two to the new state. Esc in the table (with no popover open) clears the selection.
- *Why:* APG data-grid selection keys (Shift+Space, Shift+Arrow extend; cited). Bulk tools (D38) depend on fast selection.

**INV-12. Selected rows hidden by a filter: say so.** (S, Med)
- *Today:* the commands act only on selected rows that are still listed (`InventoryPage.tsx:246-251`). Keys hidden by a filter stay in `q.selected` and come back when the filter is cleared. The meta line shows only the visible count (`:583-586`). A later Delete N… or Edit details… then silently includes rows the user forgot.
- *Change:* "12 selected (3 more hidden by filters · Clear them)". Alternatively, drop hidden keys on filter change. Saying it keeps the choice in the user's hands.
- *Why:* inference from the principle that a summary says what it counts (ui-spec §1, cited in the design review).

**INV-13. Numeric sort: blanks last, not as zero.** (S, Med; a small bug)
- *Today:* `query.ts:89-96` compares `Number(x) - Number(y)`. `Number('') === 0`, so on Equipment's "Ports used/free" (`rows.ts:159-160` is `''` for rack items and other unported rows) blanks sort among the real zeros. "Ports free ↑" then mixes full switches with rack items.
- *Change:* empty values always last, in both directions, like `valueOptions` does for pills (`query.ts:156-159`).

**INV-14. A sort button on a column that cannot sort.** (S, Low)
- *Today:* every header gets a sort button with ↑↓ (`InventoryTable.tsx:141-161`). `sortBy` silently ignores list-valued columns (Missing, Fits) (`inventorySession.ts:183-184`, `columns.ts:216-217`).
- *Change:* render a plain header (no button, no arrows, `aria-sort` omitted) when `!sortable(list, key)`.

**INV-15. Keyboard: one tab stop for the table (grid), or a fast way past it.** (L as a grid, S as shortcuts; Med)
- *Today:* each row has a checkbox, a name button, sometimes an equipment link, and ⋯ (`InventoryTable.tsx:242-271`, `Cell.tsx:56-61, 102-107`). Tabbing past 50 rows is 150 or more stops. No key focuses the filter box.
- *Change (S):* `/` focuses "Filter for any field" when focus is not in a field (the same key the backlog proposes for Find anything, so agree on one meaning). Add a skip link "Skip to pager".
- *Change (L):* `role="grid"` with a roving tabindex: arrows move between cells, Enter opens, Space toggles the row, Shift+F10 or the Menu key opens ⋯.
- *Why:* APG: a table puts every control in the tab sequence; a grid gives one tab stop (cited).

**INV-16. Row labels for checkboxes and ⋯ must name the row uniquely.** (S, Med)
- *Today:* `aria-label={`Select ${row.values[columns[0].key]}`}` (`InventoryTable.tsx:245`) and "More actions for …" (`:266`). On Ports the first column is the port label, so a screen reader hears "Select 1", "Select 1", "Select 1" for every switch's port 1. On Cables it is the cable ID, which is fine.
- *Change:* on Ports use "Select EDGE-17 port 1", with the equipment name and the port label kept as separate pieces in the accessible name.

**INV-17. Filtering is batch (Apply): keep it, but make one value one click.** (S, Med)
- *Today:* the picker opens with everything ticked (`ValuePicker.tsx:34-36`). Picking one site means clicking Select all (off), ticking the site, then Apply: three actions. "Select all" ticks every option even while "Find a value" narrows the list (`:71-84`), so "find 'Core', Select all" does not mean "all Cores".
- *Change:* an "Only" button on hover or focus of each value (Excel/Sheets-style). While the find box has text, "Select all" acts on the shown values and reads "Select the N shown".
- *Why:* NN/g supports batch with Apply for users with clear criteria (cited). The friction is in the default state, not in batch itself.

**INV-18. The pill states its value plainly.** (S, Low)
- *Today:* "Site **==** all" (`InventoryPage.tsx:808-811`, `model.ts:129`), and the picker shows "Operator ==" (`ValuePicker.tsx:55-58`) although `==` is the only operator.
- *Change:* an unfiltered pill reads "Site" with a ▾. A filtered one reads "Site: Main Campus" or "Site: 3 of 5". Drop the Operator row until a second operator exists. The ui-research §10 already proposes "Network: Network A" style, "the `==` stays if the owner prefers it", so **needs the owner (D37 approved the M5 look with `==`)**.

### Gaps
- I did not measure how screen readers (NVDA, VoiceOver) actually announce the spacer-row table today. INV-09's impact is inferred from APG, not tested.

## Label printing (TIA-606, Brady/Dymo) and LabelsPane

### Takeaway
Practice and TIA-606 put a label at **both ends** of every cable, each naming both ends. The usual medium is wrap-around self-laminating labels on a thermal or laser printer, filled by importing a CSV into the printer's software. Net-Top makes **one** label per cable on a generic A4 2×8 grid (with a header and padding that match no label stock), as a raster PDF that takes about 4.4 minutes for 5,544 labels. A label-printer CSV and an "each end" option would fit field work better.

### Cited Findings
- TIA-606-B §5.1.2 (as quoted by DuraLabel's guide): each horizontal cable is labeled with its link identifier within 300 mm of each end, and the labels identify the cabinets, panels and ports at both ends. Colour coding is recommended, not required. — [DuraLabel, Cable labeling (via search summary)](https://resources.duralabel.com/articles/cable-labeling). Note: my direct fetch of that page returned only navigation, so this is the search tool's summary of the page, not text I read.
- Labeling both ends of a cable "eliminates doubt about the cable's identity". Self-laminating wrap-around labels are "a reliable, inexpensive option for manual application in dense cable layouts". — [DigiKey, Easy-to-apply cable labels](https://www.digikey.com/en/articles/easy-to-apply-cable-labels-solve-maintenance-issues) (via search summary)
- Brady Workstation imports a true CSV (Advanced Import, in Custom Designer, Print Partner, Text Labels). It takes only the data; fonts and justification are set in the label file. Its Patch Panel app "will replicate data from patch panel ports to corresponding cable labels". — [Brady, Import data from a CSV file](https://support.bradyid.com/articles/en_US/Knowledge/How-Do-I-Import-Data-From-a-CSV-File-into-Brady-Workstation); [Brady, Formatting Excel for import](https://support.bradyid.com/articles/en_US/Knowledge/How-to-format-Excel-files-for-importing-into-Brady-software)
- Avery L7162 is a standard A4 sheet of 16 labels, 99.1 × 33.9 mm. — [Avery UK, L7162](https://www.avery.co.uk/product/address-labels-l7162-100)

### Inferences: improvements

**INV-19. "Labels for each end": two per cable, near end first.** (S, High for field use)
- *Today:* one label per cable (`labels.ts:46-71`), showing "A …" and "B …" (`LabelsPane.tsx:38-57`). The pane says "for both ends" (`:181-185`) but prints one, so the technician must print twice and both labels read A-then-B.
- *Change:* a choice "One per cable | One for each end". The second makes 2 labels per cable, each headed with its near end ("This end: EDGE-17 Gi1/0/1 → Far: PANEL-A 3"). Keep the cable ID large on both.
- *Why:* TIA-606 and common practice label both ends (cited). D38 says only "Cable labels are a PDF"; how many per cable is a design detail, not the decision. Still, check with the owner.

**INV-20. Label CSV for label-printer software.** (S, High)
- *Today:* the only output is a raster PDF (`exportLabels.ts:13-63`). The design plan records that a PDF of all 5,544 labels takes about 4.4 minutes (`docs/history/plans/2026-10-20-inventory-more.md:114`).
- *Change:* "Download for a label printer (CSV)" in the same pane: columns Cable, Label, This end, Far end (or A end, B end), one row per label, in the same order and with the same "each end" choice. Use the UTF-8 BOM as today's CSV does (`csv.ts:21`).
- *Why:* Brady Workstation imports CSV (cited). Thermal wrap-around labels are the usual medium (cited). Hebrew rendering is then the printer software's job. Dymo Connect's import was not verified (see Gaps).
- **Needs the owner (D38)?** D38 chose a PDF "so Hebrew names print". A CSV beside it does not remove the PDF, so it likely amends D38 without reopening it.

**INV-21. Make the A4 sheet match a real label stock (L7162-sized).** (S–M, Med)
- *Today:* the sheet is 794 × 1123 px with `padding: var(--s-7)`, a header line "Cable labels · Installed · page 1 of N" above the grid, and gaps of `--s-3` (`inventory.css:772-797`; `LabelsPane.tsx:211-221`). The labels have dashed borders for cutting by hand (`inventory.css:747-756`). Nothing lines up with die-cut sheets, although 2 × 8 = 16 is exactly the L7162 count.
- *Change:* a "Sheet" choice: "Plain A4 (cut by hand)" as today, or "Avery L7162 / 99.1 × 33.9 mm". The latter has no header and the stock's margins and pitch, inside a `/* hardware geometry */` block (CLAUDE.md allows raw sizes there). Put the page and date in the PDF's text layer only.
- *Why:* 16-up 99.1 × 33.9 mm A4 sheets are a stock item (cited). The L7162 margins and pitch are not verified here (see Gaps).

**INV-22. Print labels from Ports too, and from one row's ⋯.** (S, Med)
- *Today:* Print labels… is offered only on Cables and the Work list (`model.ts:371-372`). Port rows carry `cableId` (`labels.ts:29-31` already collects cables from any rows).
- *Change:* offer it on Ports, so "the ports of EDGE-17, connected" prints its cables, and add "Print label" to a cabled row's ⋯ menu.

**INV-23. Faster large PDFs: a vector text layer with an embedded Hebrew font.** (M–L, Low–Med)
- *Today:* each sheet is captured with html-to-image at up to 2× (`exportLabels.ts:24-44`).
- *Change:* draw labels as jsPDF text with an embedded Unicode TTF that covers Hebrew. This is an inference: jsPDF supports `addFont` for custom TTFs, but I did not verify RTL shaping in jsPDF. **Needs the owner (D38):** it changes how Hebrew is made printable. The owner chose to leave the 4.4 minutes (plan line 114), so this is low priority.

### Gaps
- I could not read TIA-606-C/D directly (paywalled). The both-ends rule is from vendor summaries that quote 606-B.
- I did not verify Dymo Connect's data import (Excel/CSV) or the L7162 margins and pitch. Check Avery's template before building INV-21.
- I found no source on whether TIA-606 wants the near end first. It is common vendor practice (Brady's Patch Panel app replicates port data onto the cable labels), but this is my inference.

## Small things: wording, counts, pills, disabled commands, empty states, Problems, Work list, visual details

### Takeaway
Many small frictions: list counts that ignore the header's network, implementation words shown to users ("draws only the rows on screen", "in one request"), a Problems row that says "Fill it in with Edit details" where Edit details does not exist, empty states that do not tell good news from no data, a Work list with no printable checklist, and a CSV that a malicious name could turn into a spreadsheet formula.

### Cited Findings
- Cells that begin with `=`, `+`, `-`, `@`, tab, CR or LF (and the full-width forms) can be run as formulas by spreadsheets. Mitigate by making no cell start with them, or by prefixing a single quote inside a quoted field. OWASP warns that the quote trick is unreliable in Excel after save and reopen, and offers a tab prefix there. — [OWASP, CSV Injection](https://community.owasp.org/attacks/CSV_Injection)
- Carbon: Cancel on the batch bar, or deselecting all, leaves batch mode. — [Carbon, Data table usage](https://carbondesignsystem.com/components/data-table/usage/)

### Inferences: improvements

**INV-24. CSV formula-injection guard.** (S, Med; security)
- *Today:* `csv.ts:4-5` quotes only for `"`, CR, LF and comma. A name, label or note typed as `=HYPERLINK(…)` or `@SUM(…)` goes into Excel live. The CSV is meant for Excel (the BOM, D37).
- *Change:* if a cell starts with `= + - @` or a tab/CR, prefix `'` and quote it. Do not touch numeric-looking cells such as "-48" in mono columns, or limit the check to free-text columns (name, label, notes, model, manufacturer), so a "-48V PDU" name is not changed needlessly. Add a test.
- *Why:* OWASP (cited). Names come from people typing at the rack.

**INV-25. The list menu's counts follow the header network.** (S, Med)
- *Today:* `counts` are whole-list lengths (`InventoryPage.tsx:341-348`). With Network A chosen in the header, the table shows 37 equipment while the menu says "Equipment 412". Problems shows a warning count for every network.
- *Change:* show the count under the current Network pill ("37"), with the full count in the accessible name ("37 of 412 on Network A"). Or show "37 / 412".
- *Why:* ui-spec §1, "a summary says what it counts".

**INV-26. Problems: a way to fix each problem from its row.** (M, High)
- *Today:* the "no serial number" detail says "Fill it in with Edit details" (`problems.ts:117-120`). The Problems list offers only Open details and Show in Physical (`model.ts:189-196, 236-245`), and Edit details… exists only on Equipment and Ports (`model.ts:310`). The inspector short card has no Edit details either (D49: it is on the equipment page). So the instruction has no button.
- *Change:* a per-kind **Fix…** link:
  - no serial → Equipment list with `Missing == Serial number` and those rows selected, then Edit details;
  - IP address twice → Equipment filtered by that IP;
  - faulty or disabled port with a cable → the equipment page at the port;
  - two networks on a circuit → the Trace page.

  Or simply reword the detail to name the real path ("Open it, then Edit details on its page").
- *Why:* the detail promises an action that is not on the screen. D38 says Problems "never blocks anything", and a link keeps that.

**INV-27. Problems: counts per kind, and good-news empty state.** (S, Med)
- *Today:* the Problem pill has no counts (`query.ts:137-161`), and an empty list says only "No records." (`InventoryPage.tsx:633`).
- *Change:* group by Problem by default, or show counts in the pill (INV-05). Empty state: "No problems found in the data (checked: two networks on a circuit, faulty or disabled ports with a cable, IP addresses twice, switches without a serial number, uplinks)." List the checks, so "none" is meaningful.
- *Why:* the design review's single empty-state pattern (icon, one line, the next action; Carbon/Atlassian, cited there).

**INV-28. Per-list empty states.** (S, Low–Med)
- *Today:* any list without rows says "No records." (`InventoryPage.tsx:623-634`).
- *Change:*
  - Work list: "This plan has no changes yet. Add equipment or connect cables, and the steps appear here in the order to do them."
  - Racks: "No racks yet. Add a site, node and rack in a plan."
  - Cables: "No cables yet."
  - Equipment in Installed with an empty root: point to Plan.

**INV-29. Work list: a printable checklist.** (M, Med–High)
- *Today:* the Work list can be exported to CSV and its labels printed (`model.ts:371-372`), but there is no sheet for the technician: step, action, object, where and detail, with a tick box per line.
- *Change:* "Print work list…" makes an A4 PDF like the labels and print sheets (the same html-to-image + jsPDF path, Hebrew-safe): one row per step, an empty ☐ to tick by hand, the plan name and date, page numbers. Nothing is stored, so no plan state changes.
- *Why:* D38 made the Work list "the order to do them"; it is used at the rack, on paper.

**INV-30. Work list order: disconnects before connects.** (S code, but **needs the owner (D38's approved Work list design)**; Med)
- *Today:* the order is Removed, Moved, Containers added, Equipment added, Cables connected, **Cables disconnected** (`workList.ts:33-41`), as the approved plan says (plan line 35/123).
- *Problem:* when a plan moves a cable (disconnect A02 from port 3, connect A17 to port 3), the list asks the technician to plug into a port that is still occupied. In the field one unplugs first. Removing equipment also implies unplugging its cables.
- *Change:* Cables disconnected first, then Removed, Moved, Containers, Equipment, Cables connected.

**INV-31. Wording that exposes the implementation.** (S, Low)
- `InventoryPage.tsx:656-659`: "Grouped: every record is listed (the table draws only the rows on screen)." → "Grouped: all N records, no pages."
- `BulkEditPane.tsx:81-83`: "Saved 12 direct fixes in one request." → "Fixed 12 equipment. Each one's History shows it."
- `InventoryPage.tsx:547`: placeholder "Filter for any field..." uses three dots; the app writes "…" elsewhere ("Save view…", "Delete…").
- `InventoryPage.tsx:472`: "Add in a plan" is disabled in Installed with a title only. Already in the review §7.3 for the reason; the label itself could be "Add…" with "Switch to a plan to add" in words.
- `metaText` when grouped says "Showing 1 to N of N records." even with groups folded (`model.ts:105-106`). → "N records in G groups (2 folded)".

**INV-32. Clear the selection after a many-row command, and offer Cancel.** (S, Low–Med)
- *Today:* Delete N… and Disconnect N… clear the selection on done (`InventoryPage.tsx:722-727, 738-743`). Edit details… does not (`:702-714`), so the rows stay ticked and a second edit is easy to apply by mistake. There is no one-click "Clear selection" (only the header checkbox when everything on the page is ticked).
- *Change:* after a saved bulk edit, keep the rows ticked but show "12 selected · Clear". A Clear (✕) beside the count always.
- *Why:* Carbon's batch bar has Cancel (cited). This pairs with the review's §7.4 batch bar.

**INV-33. Numbers: right-aligned, tabular.** Already in the review (ui-research §10). Confirmed still open: there is no `text-align: end` or `tabular-nums` in `inventory.css`.

**INV-34. Show the saved-view note beside the view, and limit it.** (S, Low)
- *Today:* a view whose values vanished opens with "Left out because they no longer exist: site s-7, node n-3…". The text uses raw keys and IDs (`savedViews.ts:137-158`, `InventoryPage.tsx:363-366`), for example "net net-a" or "column ip".
- *Change:* use the column and pill labels and the stored value text: "Network: Network B (renamed or removed)". A view could also store each value's text when saved, to word it.

### Gaps
- I did not see the running page (no servers, per the brief). Visual details are from code and CSS, not screenshots.
- I did not check whether a plan can both disconnect and connect the same port (INV-30's premise). `planning.Execute`'s occupancy check in a plan should be confirmed before the owner decides.

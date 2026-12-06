# Planning, the Changes drawer and patching: improvements (research notes, 2026-12-06)

Scope: `frontend/src/features/planning/` (ChangesDrawer, ChangeList, ReviewStep, StaleChanges, StaleCard, DeleteDraft, InstalledChanges, DraftPicker, confirms, deletePreview, summary, changes, changeCount, rebaseSession), `frontend/src/features/patching/` (PatchingScreen, ConnectPopover, LocationPicker, PatchingHost, patchingSession, patching.ts), `planning/range.ts`, and how Installed vs a draft is shown (`app/App.tsx`). Code was read at branch `networks-c1` (uncommitted backend work by another agent was not touched). Earlier work checked so it is not repeated: `docs/history/design-review-2026-11-25.md` §8–9 (Undo in the toast, a line for `update_details`, the draft's name in Record, cable labels while patching, the Enter hint, "Type a count"), `docs/history/ui-research-2026-11-25.md`, `docs/history/look-details-research-2026-11-26.md`, and the roadmap backlog. Overlaps are marked **(already in the review)**. Ideas that would reopen a decision are marked **needs the owner (Dn)**.

Effort: S under a day, M a few days, L a week or more. Impact: High / Med / Low.

## Q0. What to change in the code, big to small (the improvement list)

### Takeaway
The draft lifecycle is sound and matches D17–D21, but there are three real defects (a details-only draft cannot be recorded and its count is wrong; Escape and × in patching throw away previewed pairs that Done protects; the delete preview lowercases interface names). There are also a few structural gaps: conflicts show only after pressing Update draft, Undo gives no preview of what else goes, long drafts have no folding or search, and the far-end picker has no search. Most other items are wording.

### Cited Findings

**A. Draft lifecycle (create, edit, review, record, stale, delete)**

1. **A draft with only detail edits cannot be recorded, and every count leaves those edits out.** `changeCount` adds sites, nodes, racks, equipment, placements, updates, renames, removals and cables, but not `plan.details` (`planning/changeCount.ts:9-28`). `Plan.details` exists (`shared/types.ts:169-170`). `planSummary` has no Details group (`planning/summary.ts:6-13`). So the drawer says "No changes yet…" and disables **Record as installed…** (`ChangesDrawer.tsx:109-114, 126-132`, `disabled={lines.length === 0}`) on a draft that holds detail changes. The rail badge (`App.tsx:400-404, 428`) and Delete draft's "Its N changes are lost" (`DeleteDraft.tsx:49-50`, `draftLost.ts:4-5`) undercount what is lost. *Change:* add a **Details** group to `GROUPS` with one line per `update_details` entry ("EDGE-33 · Serial number, IP address"), count `details` in `changeCount`, and add a unit test that the badge equals `planSummary(...).length`. *Why:* ui-spec §1 "a summary says what it counts". NN/g says to be specific about consequences ([NN/g, Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/)): an undercount in a destructive confirm misleads. The missing line is **already in the review and the backlog**. The disabled Record and the wrong Delete count are new. *Effort:* S–M. *Impact:* High.

2. **Show the conflicts of a stale draft as soon as it opens.** Today conflicts appear only after **Update draft** returns 409 (`useUpdateDraft.ts:36-42` sets `rebaseSession`; `StaleChanges.tsx:88-122` renders only when it is set). The read-only `POST /api/plans/{id}/check` already exists and ReviewStep calls it on open (`ReviewStep.tsx:56-64`). *Change:* StaleChanges (and StaleCard) run `checkPlan` on mount and fill `rebaseSession`. The banner then says either "All N changes still fit. Update draft moves it." or "2 of N changes no longer fit", with Drop on each line before anyone presses anything. Nothing is applied, so D19 ("nothing is half-applied or automatic") holds. *Why:* NetBox Branching shows "Changes Behind" and a **Diff** tab that lists all conflicts before a sync, and runs sync and merge as a dry run by default ([NetBox Branching, Syncing & Merging](https://netboxlabs.com/docs/extensions/branching/using-branches/syncing-merging/)). Nautobot Version Control precomputes the merge "when rendering the PR view" so conflicts are known first ([Nautobot Version Control docs](https://nautobot-version-control.readthedocs.io/en/latest/version-control-operations.html)). *Effort:* S. *Impact:* High.

3. **The review step should fix the problems it finds, not only list them.** When `check.stale`, it says "Installed changed since this draft; update the draft first." but offers no button (`ReviewStep.tsx:134-137`). Conflicts are listed without Drop (`ReviewStep.tsx:141-161`), so the user must press Back, find the stale UI and come back. *Change:* put **Update draft** inside that notice (reuse `useUpdateDraft`), and **Drop** on each conflict row (reuse StaleChanges' `drop`). Then re-run the check. *Why:* GOV.UK's Check answers pattern gives every item a **Change** link from the review page and brings the user back to the same page ([GOV.UK, Check answers](https://design-system.service.gov.uk/patterns/check-answers/)). *Effort:* S. *Impact:* Med.

4. **Re-check when Installed moves during review.** The check runs again only when `plan.id` or `plan.revision` changes (`ReviewStep.tsx:64`). If someone records another plan while this review is open, the step still shows "No problems found." Record then fails with the server's 409 in `record-error`. *Change:* add `installedRevision` to the effect's dependencies (pass it from ChangesDrawer). *Effort:* S. *Impact:* Med.

5. **Undo should say what else it removes before it does it.** Undo removes dependent changes too, and the toast says so only afterwards ("also undid 3 dependent changes", `summary.ts:290-299`; `ChangeList.tsx:56-70` sends at once). Undo of an added switch also undoes its cables (status ED-15). *Change:* when a line has dependents (derivable client-side: cables whose ends are on equipment the line adds; equipment in a rack the line adds), the first click turns the button into an inline "Undo EDGE-33 and its 4 cables? [Undo 5 changes] [Keep]". With no dependents, Undo stays one click. *Why:* NN/g: confirm only when the consequence is serious, otherwise undo ([NN/g](https://www.nngroup.com/articles/confirmation-dialog/)). Silently removing 5 changes from one click is the serious case. *Effort:* M (the dependent walk mirrors the server's `remove_change`; a server "dry-run" flag would be exact). *Impact:* Med.

6. **Long drafts need folding and a find box in Changes.** D16 makes one draft per building or node, built with bulk tools that send up to 500 commands per batch (D21). ChangeList renders every line of every group, always expanded (`ChangeList.tsx:29-75`). *Change:* each group heading becomes a disclosure (`aria-expanded`), and groups over ~20 lines start closed with "Show all 48". Add a "Find in changes" box when there are more than ~30 lines. *Why:* Figma's branch review groups changes and lets you "click the page name to collapse or expand the changes in each page" ([Figma, Review branch changes](https://help.figma.com/hc/en-us/articles/5693123873687-Review-branch-changes)). *Effort:* S–M. *Impact:* Med (High at campus size).

7. **Drafts carry no age or "last edited", so old drafts cannot be told apart.** `Plan` has no created or updated time (`shared/types.ts:139-173`), and the Installed list shows a name, a chip and a count (`InstalledChanges.tsx:70-84`). *Change (backend + frontend):* store `created_at` and `updated_at` on plans (a new migration), and show "3 changes · edited 2 days ago". Sort drafts by last edit. *Why:* NetBox Branching tracks `last_sync` and refuses a sync once it falls outside changelog retention ([NetBox Branching, Syncing & Merging](https://netboxlabs.com/docs/extensions/branching/using-branches/syncing-merging/)): age matters for drafts. *Effort:* M. *Impact:* Med.

8. **One wording for "stale".** The same state reads "Installed changed" (chip, `InstalledChanges.tsx:74-77`), "behind Installed" (picker, `changes.ts:27`) and "Installed changed since this draft" (banner and card, `StaleChanges.tsx:67`, `StaleCard.tsx:36`). *Change:* use one short chip, "Needs update", plus the existing sentence. *Why:* consistency (NN/g heuristic 4, [NN/g](https://www.nngroup.com/articles/ten-usability-heuristics/)). *Effort:* S. *Impact:* Low–Med.

9. **The draft picker and the toast show technical revisions.** The picker reads "Name · revision 14" (`changes.ts:23-29`), and the saved toast reads "Saved Expansion · revision 14" (`App.tsx:242`). *Change:* the picker shows "Name · N changes" (and the stale chip). The toast names the change ("Added EDGE-33 to Expansion"; with **Undo**, **already in the review** §8.1). *Effort:* S. *Impact:* Low–Med.

10. **The two New draft forms disagree.** The Installed form (`InstalledChanges.tsx:97-132`) has no `useInlineDialog`, so Escape does not close it and focus does not return to the button. It also has no `maxLength`. DraftPicker's `NewDraft` has both (`DraftPicker.tsx:85, 115`). *Change:* use one `NewDraftForm` component in both places. *Why:* ui-spec §1 "Escape closes a confirm, form… and focus returns". *Effort:* S. *Impact:* Low.

11. **Recorded plans in Installed's list are plain strings with no links.** `InstalledChanges.tsx:139-141` flattens lines to `"${group} · ${text}"` (names joined into one string, against CLAUDE.md's "never join names") and renders a `<ul>` with inline styles (`:169-176`). *Change:* reuse `ChangeList` (read-only, grouped, Pieces, with `onGo` to Installed for what still exists). *Effort:* S. *Impact:* Low–Med.

12. **Notices after a draft disappears.** "This draft was recorded" / "This draft was deleted" (`App.tsx:302-306`) has no period and no name. *Change:* "“Expansion” was recorded by Dana · 14:25. You are on Installed." (the recorded plan carries `recordedBy` and `recordedAt`). *Effort:* S. *Impact:* Low.

13. **Delete draft: scale the friction to what is lost.** Today it is one inline confirm whatever the size (`DeleteDraft.tsx:41-79`), and it cannot be undone (`DELETE /api/plans/{id}`). *Change:* keep it as it is for small drafts. For drafts with many changes (say ≥ 50), list the counts per group in the confirm ("120 cables, 6 switches, 2 racks"). *Why:* NN/g reserves typed confirmation for rare high-stakes cases and asks that consequences be specific ([NN/g](https://www.nngroup.com/articles/confirmation-dialog/)). GOV.UK: warning buttons are for "actions with serious destructive consequences that cannot be easily undone" and must not rely on red alone ([GOV.UK, Button](https://design-system.service.gov.uk/components/button/)). *Effort:* S. *Impact:* Low–Med. (A typed name is possible but is probably overkill for one team; leave it for the owner.)

**B. Change lines (wording)**

14. **Equipment-added lines print raw role and kind.** `summary.ts:158` writes `${e.role} ${e.kind}`, giving "aggregation switch", "backbone switch" and "passive panel". The UI elsewhere says AGG and BB (ui-spec §1), and `kindLabel` exists (`shared/equipment.ts:18-20`). *Change:* "EDGE-33 · Access switch · A03 U5", "AGG-04 · AGG switch", "PANEL-C · Patch panel". *Effort:* S. *Impact:* Low–Med.

15. **Removed lines say what but not where.** "EDGE-17 with 3 cables" (`summary.ts:223-233`) gives no rack or unit, unlike added and moved lines. The Work list and the technician need the place. *Change:* "EDGE-17 · A03 U5 · with 3 cables" from `wasEquipment`. *Effort:* S. *Impact:* Med (it feeds Inventory's Work list, which builds on `planSummary`, `inventory/workList.ts:67`).

16. **A cable line has no verb or label.** "A · Port 1 ↔ B · 4" relies on the group heading. *Change:* keep it, but show the cable label when one is set (once patching sets labels, **already in the review** §9.1). *Effort:* S. *Impact:* Low.

17. **Too many verbs for "take it out of the plan".** These are all in use: **Undo** (`ChangeList.tsx:69`), **Drop** (`StaleChanges.tsx:116`), **Drop from plan** / **Remove in plan** (`ContainerFoot.tsx:100`), **Delete in plan** (`EditConfirms.tsx:73`), **Disconnect in plan** (`EditConfirms.tsx:132`), **Undo last** (patching). The domain verbs (Delete, Disconnect) are fine. Undo and Drop are the same command (`remove_change`). *Change:* a short glossary in ui-spec, and use "Undo" everywhere `remove_change` is meant, Drop included, or "Remove from draft". **Needs the owner (D19)**, which names both "Drop" and "Undo". *Effort:* S. *Impact:* Low–Med.

**C. Delete previews and cut circuits**

18. **Bug: the delete preview lowercases interface names.** `endLabel` returns `${equipment.name} ${label.toLowerCase()}` (`deletePreview.ts:75-79`), so "Gi1/0/49" becomes "gi1/0/49" and "Te1/1/1" becomes "te1/1/1". Tests expect "EDGE-17 port 1" (`deletePreview.test.ts:30-39`), written before interface names existed (M5b 11b). *Change:* keep the stored label, "EDGE-17 · Port 1 → AGG-03 · Gi1/0/1", as Pieces. *Effort:* S. *Impact:* Med (wrong names in a destructive confirm).

19. **The delete and disconnect confirms show cable IDs, not names, and join names into strings.** `deleteLines` lists up to 8 raw `cableIds` (`deletePreview.ts:162-168`). The disconnect title is `Disconnect ${linkId}?` (`:199`). Titles and circuits are built as plain strings (`:172-183`), against CLAUDE.md "Never join names into one string" (bidi). *Change:* name a cable by its label, else by its two ends ("EDGE-17 · Port 1 ↔ PANEL-A · 4"). Return `TextPiece[]` and render with `Pieces`. *Effort:* S–M. *Impact:* Med.

20. **Say who loses their way up, not only which circuits are cut.** Today the preview lists circuits "X → Y" (`deletePreview.ts:87-111`), with no cap on the list (`EditConfirms.tsx:52-58`). An HDF can cut 100+ circuits. *Change:* (a) put a headline first that reuses the map's `hierarchySelection.dependents` / cut-off logic: "3 switches lose their only way up: EDGE-17, EDGE-18, EDGE-21". Two-uplink switches are listed as "keep another way up". (b) Cap the list at 8, with "Show all 112". *Why:* NN/g: "Be specific and inform users about the consequence of their action" ([NN/g](https://www.nngroup.com/articles/confirmation-dialog/)). Losing service matters more to the user than a count of circuits. *Effort:* M. *Impact:* High.

21. **Confirm vs undo inside a plan.** A delete or disconnect in a plan can be undone from Changes, so by NN/g's rule ("Do not use confirmation dialogs for routine actions"; prefer undo, [NN/g](https://www.nngroup.com/articles/confirmation-dialog/)) the confirm could become a toast with Undo. D18 requires the confirm with its preview, and the preview (item 20) is valuable. *Change:* keep the confirm for equipment that cuts circuits. Allow a one-click **Disconnect** with Undo in the toast for a cable that cuts no circuit. **Needs the owner (D18)**. *Effort:* S once Undo-in-toast exists. *Impact:* Med.

**D. Patching**

22. **Bug: Escape and × drop previewed pairs without asking.** Done asks first when range pairs are waiting (`PatchingScreen.tsx:751, 755-766`). But Escape on the screen calls `onClose()` directly (`:289-293`), and so does the × (`:437-444`). *Change:* route all three through one `requestClose()` that opens `DoneConfirm` when `waiting`. *Why:* ui-spec §7 "Done asks before pairs that are only a preview are lost"; NN/g user control and freedom. *Effort:* S. *Impact:* Med–High.

23. **"Made here" has Undo only for the last cable.** `undoLast` pops one (`:257-270`); the list has no per-row action (`:620-640`). *Change:* a quiet Undo on each made row (the same `remove_change add_cable:<id>`). Keep Undo last as the shortcut. *Effort:* S. *Impact:* Med.

24. **Undo a whole range from where it was made.** A range of 48 is one batch, but Undo is per change (D21). The only way back is 48 Undos. *Change:* "Undo this range (48)" on the Made here group, sending 48 `remove_change` calls, or a server batch of `remove_change` (not allowed in `batch` today, status §M5c). **Needs the owner (D21)** "Undo stays per change". *Effort:* M. *Impact:* Med.

25. **Range: skip taken jacks instead of blocking.** `rangePairs` pairs the n-th jack on both sides, and a taken jack makes a problem pair (`range.ts:89-104, 120-122`). "Skip" then leaves the near jack uncabled and the numbering misaligned. *Change:* a choice, "Use the next free jack on the right", that pairs the near run with the far side's free jacks only. Show it in the pairs list as before. *Why:* Device42's bulk back-connectivity takes a start and end port on one panel and a start port on the other, the same model as today ([Device42, Creating patch panels from scratch](https://docs.device42.com/infrastructure-management/connectivity/patch-panels/creating-patch-panels-from-scratch-in-device42-an-example/)). Skipping used ports is the common real-world case when part of a panel is already patched. This is an inference, not a cited Device42 feature. *Effort:* M. *Impact:* Med.

26. **The free count in the To head counts both sides.** `freeCount` counts every uncabled endpoint of the equipment (`patching.ts:219-225`), and it shows as "N free" beside a Front/Rear choice (`PatchingScreen.tsx:520-524`). An empty 24-position panel says "48 free" while 24 are on the chosen side. The picker option says the same (`LocationPicker.tsx:193`). *Change:* count the shown side ("24 free on Front"). *Effort:* S. *Impact:* Low–Med.

27. **Problem texts in range pairs show cable IDs.** "… is already cabled (link-xyz)" (`range.ts:122`). *Change:* "… is already cabled to PANEL-B · 7". *Effort:* S. *Impact:* Low.

28. **Names joined into strings in patching.** The far name in the pairs list (`PatchingScreen.tsx:599-602`), "No free jack left on {name}" (`:720`) and the popover's recent chips (`ConnectPopover.tsx:98-99`) are not isolated with `Name`. *Change:* use `Name`/`Pieces`. *Effort:* S. *Impact:* Low (High for Hebrew names).

29. **ConnectPopover silently replaces a bad count with 6.** `count` falls back to 6 when the text is not a number (`ConnectPopover.tsx:87`). *Change:* show "1–500" under the field and disable Choose far end… until it is valid, as the screen does (`PatchingScreen.tsx:727-728`). *Effort:* S. *Impact:* Low.

30. **Swap From and To.** The near equipment is fixed for the screen's life (`PatchingScreen.tsx:94-95`). Patching a panel "from the other side" means closing and reopening. *Change:* a ⇄ button in the bar when a far end is chosen, starting from its next free jack. *Effort:* S–M. *Impact:* Low–Med.

**E. Location picking**

31. **Add a search to the far-end picker.** It is four selects, Site › Node › Rack › Equipment (`LocationPicker.tsx:92-199`). At campus size (about 300 racks and 40–50 nodes per site, status §campus) reaching a known panel takes four list scans. *Change:* a "Find equipment…" box above the selects. Results show `PlacePath` (Site › Node › Rack) and free count, and choosing one sets all four selects. It is a search, not "one long list". **Touches D28** ("never one long list"), so the owner should confirm. *Why:* the Ctrl+K "Find anything" in the backlog is the same idea app-wide (**already in the review**, §1). *Effort:* M. *Impact:* Med–High.

32. **Same-rack and same-node shortcuts.** The popover offers up to 3 recent targets (`ConnectPopover.tsx:46-48`). *Change:* also offer "In this rack: PANEL-A (12 free)", the first passive in the near rack or node, which `farDefault` already computes (`patching.ts:252-296`). *Effort:* S. *Impact:* Low–Med.

**F. Installed vs draft across the app**

33. **One actionable hint for "you are on Installed".** There are six wordings: "Open a plan first" (`PhysicalExplorer.tsx:258`), "Open a plan to connect or disconnect." (`EndpointEdit.tsx:32`), "Installed is read-only. Open a plan to …" (`containers.ts:34`), "Switch to a plan in the top bar to add or move equipment." (`LibraryItems.tsx:126`), "Switch to a plan to open the Work list" (`inventorySession.ts:82`), "Switch to a plan to add equipment" (`InventoryPage.tsx:467`), plus the rail's "Add: open a plan first" (`App.tsx:415`). None of them has a button. *Change:* one shared component, "Installed is read-only. [Open “Expansion”] [New draft…]" (the most recent current draft, else New draft), used everywhere. *Why:* NN/g on modes: make the mode visible and the switch easy ([NN/g, Modes](https://www.nngroup.com/articles/modes/)). This was cited for the plan band in the design review; the actionable hint is new. *Effort:* S–M. *Impact:* Med.

34. **"Plan: New draft" in the header when no draft exists.** `App.tsx:384-386` labels the Plan button "Plan: New draft", but pressing it only switches context (and opens Changes). *Change:* "Plan" alone, and Changes opens on the New draft form when there are no drafts. *Effort:* S. *Impact:* Low.

**G. Record step fields and small details**

35. **The note placeholder is a sample, not guidance.** "e.g. Installed EDGE-18 in A03 U5, patched port 1 to PANEL-A 4" (`ReviewStep.tsx:194`). *Change:* a hint under the field: "What was done on site and who did it; a ticket number if there is one". Optionally prefill "Recorded by" from the remembered name, which is already done (`changes.ts:113-119`). *Effort:* S. *Impact:* Low.

36. **The Record button and the declaration.** The button says "Record N changes" (`ReviewStep.tsx:223-226`). GOV.UK puts a short declaration before the button ("to the best of your knowledge… correct") and uses a button that states the action ([GOV.UK, Check answers](https://design-system.service.gov.uk/patterns/check-answers/)). The app already has "Only record what is physically done." (`:168-175`). *Change:* move that notice directly above the button, and name the draft in the button (**already in the review** §8.3). *Effort:* S. *Impact:* Low.

37. **The ChangesDrawer head shows only "N changes".** In Plan the head is the picker plus a hint (`ChangesDrawer.tsx:107-110`). *Change:* "N changes · in 4 groups · current on Installed", so the state is visible without the header. *Effort:* S. *Impact:* Low.

### Inferences
- The highest-value order: 1 (record bug and counts), 22 (lost pairs), 18 (lowercase bug), 2 and 3 (conflicts up front and fixable in review), 20 (who loses their way up), 31 (far-end search), 6 (fold long drafts), 33 (actionable Installed hint), then the wording batch (8, 9, 14, 15, 17, 19, 26–29).
- Items 1, 18, 22 and 26 are defects against the app's own spec (ui-spec §1 "a summary says what it counts", §7 "Done asks before … lost", CLAUDE.md "never join names"). They need no owner decision.
- Items 17 (D19), 21 (D18), 24 (D21) and 31 (D28) need the owner.

### Gaps
- The undo dependents of `remove_change` (item 5) are computed by the server. I did not read the Go side (another agent is editing backend files), so the exact dependent rules must be confirmed in `internal/planning` before a client-side preview is built.

## Q1. How comparable tools handle proposed vs installed change, staged changes and review

### Takeaway
NetBox Branching, Nautobot Version Control and Figma all show **what is behind and what conflicts before you act** (dry run or precomputed merge), and review the whole branch, not a chosen part. Net-Top already matches the whole-plan rule (D20). It should borrow the up-front conflict list and dry run (items 2–4) and grouped, foldable review (item 6). Revert after merge and approval workflows are M7 territory.

### Cited Findings
- NetBox Branching: a branch is provisioned in its own PostgreSQL schema. It is synced from main ("replicates all recent changes from main into the branch", listed under **Changes Behind**) and merged (listed under **Changes Ahead**), and can be reverted ("replayed in reverse order") unless archived — [NetBox Branching](https://netboxlabs.com/docs/extensions/branching/); [Syncing & Merging](https://netboxlabs.com/docs/extensions/branching/using-branches/syncing-merging/)
- NetBox Branching: in the UI, sync and merge run as a **dry run by default**, and "Commit changes" must be checked to apply. Conflicts must be explicitly acknowledged ("Acknowledge conflicts"). The form shows the 25 most recent conflicts and the **Diff** tab lists all of them. Syncing resolves a conflict by taking main's value — [Syncing & Merging](https://netboxlabs.com/docs/extensions/branching/using-branches/syncing-merging/)
- NetBox Branching: a branch whose `last_sync` falls outside changelog retention can no longer be synced, so they advise to "sync frequently" — [Syncing & Merging](https://netboxlabs.com/docs/extensions/branching/using-branches/syncing-merging/)
- NetBox Branching: a **Share** button on object pages copies a link that keeps the branch, because the plain URL does not — [NetBox Branching](https://netboxlabs.com/docs/extensions/branching/)
- Nautobot Version Control: a Diffs page to "review/confirm your changes prior to submitting a pull request". PR reviews are comment, approve or block. The merge is "precomputed when rendering the PR view" to detect conflicts, and a PR must be conflict-free to merge — [Nautobot Version Control](https://nautobot-version-control.readthedocs.io/en/latest/version-control-operations.html) (search summary; some pages are old doc versions)
- Figma branching: updates from main are applied as a whole (no cherry-pick). Review covers the whole branch ("There isn't a way to approve some changes and reject others"). Merging archives the branch, and a checkpoint is kept before a merge — [Figma, Guide to branching](https://help.figma.com/hc/en-us/articles/360063144053-Guide-to-branching); [Merge branch into main file](https://help.figma.com/hc/en-us/articles/5691189138839-Merge-branch-into-main-file)
- Figma review groups changes by page with collapse/expand, has side-by-side or overlay compare, and has arrows to step between changes — [Figma, Review branch changes](https://help.figma.com/hc/en-us/articles/5693123873687-Review-branch-changes)
- Net-Top today: a stale draft's conflicts appear only after Update draft (`useUpdateDraft.ts:36-42`). Review checks on open (`ReviewStep.tsx:56-64`) but offers no fix there (`:134-161`).

### Inferences
- Borrow now: the dry-run and precomputed conflicts (items 2, 3, 4), the grouped, foldable list with stepping between changes (item 6; a "next / previous change" pair on the Go links would mirror Figma's arrows), and NetBox's Share idea, which is the backlog's "address bar keeps where you are" (**already in the review**).
- Do not borrow: NetBox's "acknowledge conflicts and merge anyway" (it contradicts D19/D20: nothing is half-applied, and the check must pass), partial approval or recording (D20), and revert of a recorded plan (status says a recorded plan cannot be reverted. A "revert plan" that drafts the inverse changes would be a new feature, **needs the owner (D20, locked 10)**).
- Approval and review states (Nautobot's approve/block) belong to M7 "review/approval" in the roadmap. Not now.

### Gaps
- Sunbird dcTrack's change-control model (requests, work orders, the "Gatekeeper", Request Bypass) is only mentioned in a Raritan help page ([Raritan KX III help](https://help.raritan.com/kx-iii/v3.1.0/en/33634.htm)). I found no public dcTrack page that describes its planned/installed states or its work-order UI, so no dcTrack claim is made beyond that. Device42 change management was not researched.

## Q2. Destructive-action confirms, previews of impact, undo vs confirm

### Takeaway
Confirm only what is serious and cannot be undone. Name the consequence specifically, label buttons by outcome, and prefer undo for routine reversible actions. Net-Top already names buttons by outcome. Its gaps are specificity (IDs, lowercased names, no "who loses service"), unbounded lists, and confirming reversible plan edits (D18).

### Cited Findings
- "Use a confirmation dialog before committing to actions with serious consequences"; "Do not use confirmation dialogs for routine actions"; be specific about the consequence and avoid "Are you sure?"; label buttons by outcome ("Delete file" / "Keep file"); no default answer; typed confirmation only for rare high-stakes cases; offer undo where possible — [NN/g, Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/)
- Warning buttons are for "actions with serious destructive consequences that cannot be easily undone by a user". Use a different button for the first action and the warning button for the final confirm, and do not rely on red alone. Double-click prevention only when research shows double submits, with server-side protection too — [GOV.UK, Button](https://design-system.service.gov.uk/components/button/)
- Atlassian: the primary button "should reflect the modal title"; "use action verbs that indicate what happens"; "Don't rely on color alone to indicate severity" — [Atlassian, Modal dialog usage](https://atlassian.design/components/modal-dialog/usage)
- Net-Top today: outcome-named buttons ("Delete in plan", "Disconnect in plan", "Delete draft", "Close without connecting") already follow this (`EditConfirms.tsx:73,132`, `DeleteDraft.tsx:69`, `PatchingScreen.tsx:814`). Record has a ref guard against double sends (`ReviewStep.tsx:55, 77`), and the server is idempotent (RC-09), matching GOV.UK.

### Inferences
- Delete draft is the one truly irreversible action in this area. It deserves the specific count fix (item 1) and per-group counts for large drafts (item 13).
- Plan deletes and disconnects are reversible (Undo in Changes), so NN/g would favour undo. D18 keeps the confirm. A middle path is item 21 (**needs the owner, D18**).
- Undo with dependents (item 5) is where a small confirm earns its place, because one click removes several changes.

### Gaps
- No user research exists on how often the owner's team mis-deletes or mis-patches. NN/g's "task analysis" advice would need it.

## Q3. Patching UX: bulk port-to-port, range connect, patch-panel workflows

### Takeaway
Net-Top's range model (near start + count, far start, numbered pairs) is the same model DCIM tools use. Its gaps are safety (Escape loses pairs), recovery (undo per made row and per range), skipping used jacks, the far-end search, and labels while patching (**already in the review**).

### Cited Findings
- Device42 bulk back connectivity: choose Panel A, "enter 1 for the beginning port # from and enter 48 for the port # to", then Panel B and its starting port. Switch-to-panel patching in bulk is recommended through an Excel/API import with columns "number | patch_panel_id | switch | switchport" — [Device42, Creating patch panels from scratch](https://docs.device42.com/infrastructure-management/connectivity/patch-panels/creating-patch-panels-from-scratch-in-device42-an-example/)
- Device42 also supports drag-and-drop connections one port at a time on the panel layout page (since v5.11; from an older Device42 blog found by search, now redirecting, so treat it as dated) — [Device42 patch panels docs index](https://docs.device42.com/infrastructure-management/connectivity/patch-panels/)
- NetBox cables: a cable has Status (Active, **Planned**, Decommissioning), Label ("an arbitrary label used to identify the cable"), Color and Length. In bulk creation each side takes a comma-separated list of terminations, "the order of each list determines how the cable is wired" — [NetBox, Cable](https://netboxlabs.com/docs/netbox/models/dcim/cable/)
- Net-Top today: range pairs are run order on both sides (`range.ts:70-105`), "Skip the N pairs that can't be made" (`PatchingScreen.tsx:685-694`), Undo last only (`:257-270`), and Done asks but Escape and × do not (`:289-293, 437-444, 751`).

### Inferences
- NetBox's ordered lists and Device42's start/end/start are both "pair the n-th with the n-th". Net-Top's preview with ✓/⚠ per pair is richer than either. The improvements are recovery and skipping (items 22–25), not a new model.
- NetBox's per-cable Status "Planned" is the single-object version of what Net-Top does with whole drafts. Nothing to borrow, but it confirms that "planned vs installed" belongs in the data and not in a colour alone (Net-Top already marks Proposed and draws it dashed).
- Cable colour and length while patching could follow the label idea later. Low priority, not in the data model (D23 cable fields would need checking).

### Gaps
- No primary source was found for Sunbird dcTrack's or Device42's current UI for front-port range patching (only back connectivity and imports). Hover/overwrite behaviour of Device42 is cited in the earlier design review and not re-verified here.

## Q4. Small things: wording of change lines, counts, stale messages, record fields

### Takeaway
Wording is mostly good (names, not IDs; outcome buttons). The remaining issues are a raw role/kind in added lines, a removed line without a place, three phrasings for "stale", revisions shown to users, scattered verbs for `remove_change`, and six different "open a plan" hints without a button.

### Cited Findings
- Code evidence: items 8, 9, 12, 14, 15, 17, 26–29, 33–37 above (file:line in each).
- GOV.UK Check answers: group answers under headings, give each a Change link with screen-reader text naming what it changes, and put a confirmation statement before the submit button that states the action — [GOV.UK, Check answers](https://design-system.service.gov.uk/patterns/check-answers/)
- NN/g heuristic 4 (consistency and standards) — [NN/g, 10 heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/)

### Inferences
- One small "wording" task could carry items 8, 9, 12, 14, 15, 27, 28 and 33 together (all S). Item 17 waits for the owner (D19).
- The Undo buttons already have screen-reader text naming the change (`ChangeList.tsx:59` `aria-label="Undo: …"`), matching GOV.UK's advice. Keep that pattern for the new Drop-in-review and per-row patching Undo.

### Gaps
- Whether the owner's team prefers "Needs update" or the current "Installed changed" was not asked. This is a wording choice for the owner.

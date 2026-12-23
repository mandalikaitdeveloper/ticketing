# DESIGN review r2: fiori-responsive-rules

Reviewed commit: be7fc9ed · Delta: 281a61b2..be7fc9ed · Stage: DESIGN (workflow-docs review)
Reviewer: AGY CLI 1.6.3, model `gemini-4-neon-high`, `--mode plan --sandbox`

Verdict: s1 APPROVED (2 low), s2 REVISE (1 medium, 2 low), s3 APPROVED (1 low).

## Dispositions

- s1 F1 (DS-F02 cites only the phone action): accepted. DS-F02 now cites the whole DS-L08 layout below `lg`.
- s1 F2 (json "A worklist has no filters"): accepted. It says "no filter row (DS-F02)".
- s2 F1 (medium, "from md the primary action stays in the header" conflicts with DS-B02): accepted. From `md`, page actions stay in the header and finishing actions in the footer (DS-F02, DS-B02). Applied in DESIGN.md DS-L08, the json, ADR 0028, frontend-design SKILL.md, actions-and-messages.md, responsive.md, and component-map.md.
- s2 F2, s2 F3, s3 F1 (sentence length, chained steps): accepted and split.

Fix commit: aa87b787 (coordinator edit; round 3 reviews it).


## Reviewer reply, slice s1

Verdict: APPROVED
Summary: All eight accepted round-1 findings for slice s1 are fixed across `docs/DESIGN.md`, `docs/architecture/0028-responsive-fiori-merge.md`, and `docs/design.rules.json`, and the delta matches the plan's user decisions and both recorded coordinator decisions. Every added or edited English sentence meets the ASD-STE100 word limits. Two low-severity wording asymmetries remain, with no high or medium findings open.

Findings:
- id: F1
  severity: low
  rule: DS-F02, DS-L08
  path: docs/DESIGN.md:598-602
  evidence: In `DS-F02` (`docs/DESIGN.md:598-602`, `docs/design.rules.json:324`), the added sentence `Exception: on a phone (below md) it sits in the sticky bottom action bar (DS-L08).` qualifies only `Its primary action`, while the first sentence (`A list report MUST show, top to bottom: the title, optional tabs, the filter row, the table.`) still states an unqualified `MUST` for the filter row and table without noting that below `lg` `DS-L08` moves filters into a `Sheet` and uses object-cell cards on a phone or when a table overflows `md`–`lg`.
  fix: Add a brief exception to `DS-F02` in `docs/DESIGN.md:598-602` and `docs/design.rules.json:324` covering the below-`lg` layout (`Below lg, see DS-L08 for the filter Sheet and object-cell cards.`), or broaden the existing `Exception:` sentence to cover both layout and primary-action placement.

- id: F2
  severity: low
  rule: STE-1
  path: docs/design.rules.json:300
  evidence: Under `DS-L08`, `docs/design.rules.json:300` states `A worklist has no filters.`, whereas `docs/DESIGN.md:357-358` states `A worklist has no filter row (DS-F02).` and `DS-F02` (`docs/DESIGN.md:601-602`, `docs/design.rules.json:324`) states `A worklist has no filter row; it uses tabs with counts.` A worklist filters by status tabs; it specifically omits the filter row (and therefore the filter `Sheet`).
  fix: Change `A worklist has no filters.` at `docs/design.rules.json:300` to `A worklist has no filter row (DS-F02).` to match `docs/DESIGN.md:357-358` and `DS-F02`.

Round-1 check:
- F1: fixed — `docs/DESIGN.md:900-901` now reports `3.12:1 on background` (`0.12` above `3:1`) and places the condition before the instruction (`If a neighbor token changes, re-run the script.`).
- F2: fixed — `docs/design.rules.json:103` sets `"severity": "error"` on `DS-T04`, matching `MUST NOT` in `docs/DESIGN.md`.
- F3: fixed — `docs/DESIGN.md:300-306` scopes the filter row to `from lg` and cites `DS-L08` for the `Sheet` and phone primary action; `docs/DESIGN.md:514` aligns the list header table with `from md` and phone `DS-L08`; `DS-F02` and `DS-B02` in `docs/DESIGN.md` and `docs/design.rules.json` now cite the `DS-L08` phone exception (minor low-severity wording gap in `DS-F02` tracked as F1 above).
- F4: fixed — `docs/DESIGN.md:341-360`, `docs/architecture/0028-responsive-fiori-merge.md:16-20,32,39`, and `docs/design.rules.json:300` split below-`lg` into phone (`below md`) and `md` to below `lg` (`768px` to `1023px`) matching the recorded coordinator decision.
- F5: fixed — `DS-B01` and `DS-B03` in `docs/DESIGN.md:670-675,687-689` and `docs/design.rules.json:460,476` align with the recorded coordinator decision (`Simpan` only among save/create/send actions; `DS-B03` decision pair keeps `success` / `destructive`).
- F6: fixed — `docs/DESIGN.md:887-888` now states `Each target value is the value closest to the current token, in the same hue family, that reaches the target ratio.`
- F7: fixed — `docs/DESIGN.md:871,975,976` replace `the foundation branch` with `a later approved feature/ branch`.
- F8: fixed — `DS-L08` (`docs/design.rules.json:300`) and `DS-O05` (`docs/design.rules.json:444`) are split into short sentences within the 20-word procedural and 25-word descriptive limits.

Coverage: Read `/tmp/fiori-rules/delta-be7fc9ed-s1.diff` in full (312 lines); read `docs/reviews/2026-12-24-fiori-responsive-rules-design-r1.md` (Dispositions and slice s1 findings), `docs/plans/2026-12-24-fiori-responsive-rules.md` (user decisions and ledger), `docs/conventions/writing-standard.md`, and the contextual sections of the changed slice-s1 files (`docs/DESIGN.md` lines 290–375, 485–620, 640–710, 850–988; `docs/architecture/0028-responsive-fiori-merge.md` lines 1–80; `docs/design.rules.json` lines 95–120, 285–335, 435–485). Checked all added and modified English sentences for word counts, checked JSON escaping on all changed `docs/design.rules.json` entries, and verified internal anchor `#list-header-with-category-and-status-tabs` at `docs/DESIGN.md:494`.
Limitations: Shell commands were prohibited, so `JSON.parse` on `docs/design.rules.json` and git commit hashes (`281a61b2`, `be951b9e`, `be7fc9ed`) could not be verified by command execution. Files outside slice s1 (slices s2 and s3) were not reviewed.

## Reviewer reply, slice s2

Verdict: REVISE
Summary: Eight of the nine round-1 findings for slice s2 are fixed, and the delta aligns with the 2026-12-24 user decisions and both coordinator decisions. One medium defect was introduced by the delta: stating unconditionally that the primary action stays in the header `From md` in `actions-and-messages.md`, `responsive.md` (under `Object page`), and `component-map.md` contradicts DS-B02's footer placement for finishing actions (`"Simpan"`, `"Tambah"`). Two low writing-standard defects remain: a 23-word procedural sentence in `list-and-table.md` and chained sequential instructions in `responsive.md` (leaving round-1 F5 partially unfixed).

Findings:
- id: F1
  severity: medium
  rule: DS-B02, DS-L08
  path: .agents/skills/frontend-design/references/actions-and-messages.md:40-41
  evidence: The delta adds `From \`md\`, it stays in the header (\`references/responsive.md\`, DS-L08).` at `actions-and-messages.md:40-41`, `From \`md\`, keep it in the header.` at `responsive.md:62` (under `### Object page`, which line 58 explicitly scopes to `display, edit, and create`), and `From \`md\`, the action stays in the header.` at `component-map.md:19`. Because `From \`md\`` covers all tablet and desktop widths and includes edit/create object pages whose primary action is a finishing action (`"Simpan"`, `"Tambah"`), this directly contradicts DS-B02 (`docs/DESIGN.md:664`: `Finishing actions (save, create, cancel) MUST sit in the footer of the page or dialog`), `actions-and-messages.md:13,37`, `floorplans.md:114-116`, `object-and-form.md:133`, and `SKILL.md:110`.
  fix: Qualify the `From \`md\`` placement in `actions-and-messages.md:40-41`, `responsive.md:61-62`, and `component-map.md:19` so page actions stay in the header and finishing actions stay in the footer (DS-B02) — for example, in `responsive.md:62`: `From \`md\`, keep page actions in the header and finishing actions in the footer (DS-B02).`

- id: F2
  severity: low
  rule: STE-6
  path: .agents/skills/frontend-design/references/list-and-table.md:117-118
  evidence: The added procedural sentence `Plan about 8 columns at full width and 3 to 5 in a narrow panel or in the band \`md\` to below \`lg\`.` contains 23 words, exceeding the 20-word limit for procedural sentences (`docs/conventions/writing-standard.md` Rule 6).
  fix: Split into two sentences of 20 words or fewer, e.g., `Plan about 8 columns at full width. Plan 3 to 5 columns in a narrow panel or from \`md\` to below \`lg\`.`

- id: F3
  severity: low
  rule: STE-8
  path: .agents/skills/frontend-design/references/responsive.md:90
  evidence: Round-1 F5 asked to split step 2 into single-instruction sentences (`docs/conventions/writing-standard.md` Rule 8), but line 90 still combines two sequential actions in one sentence (`Open its detail and go back.`). In the same verify list, the modified step 4 at `responsive.md:94-96` also combines sequential actions in single sentences (`type into a free-text field, resize, and check that the text and errors stay.` and `On a page form, press "Batal" and check "Buang perubahan?".`).
  fix: Split `Open its detail and go back.` at line 90 into `Open its detail. Go back.` and split the sequential actions in step 4 at lines 94-96 into one instruction per sentence (e.g., `Type into a free-text field. Resize the screen. Check that the text and errors stay. Press Escape. Check "Buang isian?". On a page form, press "Batal". Check "Buang perubahan?".`).

Round-1 check:
- F1: fixed — `visual-alignment.md:48-59,94-98,105` and `SKILL.md:146` align 44 px touch targets, add `Form label (DS-T04)` and `Layout below lg (DS-L08)` under `Binding now`, and add `Accessibility targets` citing `docs/DESIGN.md` → `Accessibility targets (target)`.
- F2: fixed — breakpoint boundaries now align across `SKILL.md`, `actions-and-messages.md`, `component-map.md`, `floorplans.md`, and `responsive.md` per the `md`-to-`lg` coordinator decision (see new F1 for the `From md` footer contradiction introduced by the rewrite).
- F3: fixed — `list-and-table.md:117-122` and `responsive.md:34,82` separate phone cards (`below md`) from `md`–`< lg` fitting tables with an object-cell card fallback.
- F4: fixed — `SKILL.md:112-113`, `actions-and-messages.md:30`, and `object-and-form.md:140-142` scope `success` to `"Simpan"` among save, create, and send actions while keeping `success` / `destructive` for DS-B03 decision pairs.
- F5: not fixed — `responsive.md:9-10` (`components/ui/` and split sentences) and `responsive.md:71-72` (split DS-O05 sentences) are fixed, but step 2 at `responsive.md:90` still chains two sequential actions (`Open its detail and go back.`).
- F6: fixed — `responsive.md:48` replaces `grants` with `permissions`.
- F7: fixed — `responsive.md:35` notes `(list report only; a worklist has no filter row, DS-F02)` and `responsive.md:94-96` separates `Form dialog:` from page form `"Batal"`.
- F8: fixed — `actions-and-messages.md:112-113` adds the DS-O05 `"Buang isian?"` confirmation bullet under `## Confirmation`.
- F9: fixed — `object-and-form.md:55` changes `"Jumlah / Satuan"` to `"Jumlah / satuan"`.

Coverage: Read `/tmp/fiori-rules/delta-be7fc9ed-s2.diff` in full (lines 1–306), `docs/reviews/2026-12-24-fiori-responsive-rules-design-r1.md` (Dispositions and slice s2 findings F1–F9), `docs/plans/2026-12-24-fiori-responsive-rules.md`, `docs/conventions/writing-standard.md`, relevant sections of `docs/DESIGN.md` (Typography/DS-T04, Layout/DS-L08, Floorplans/DS-F02, DS-G01, DS-O05, DS-B01–B03, Fiori Visual Alignment, Accessibility targets), `docs/architecture/0028-responsive-fiori-merge.md`, and the changed context in all 8 files modified by the slice s2 delta under `.agents/skills/frontend-design/` (`SKILL.md`, `references/{actions-and-messages,component-map,floorplans,list-and-table,object-and-form,responsive,visual-alignment}.md`). Checked every added/changed English sentence for word count and STE rules, verified cross-file references and headings, and checked alignment with the plan's user decisions and the two coordinator decisions.
Limitations: No shell commands were run per the tool rule, so git commit ancestry (`281a61b2..be7fc9ed`) could not be independently verified via `git diff`. Slices s1 and s3 of commit `be7fc9ed` were out of scope and not reviewed beyond cross-checking referenced rules and headings in `docs/DESIGN.md` and `ADR 0028`.

## Reviewer reply, slice s3

Verdict: APPROVED
Summary: All five accepted round-1 findings for slice s3 (F1–F5) are fixed, and the delta aligns with `docs/DESIGN.md`, the plan's user decisions, and both coordinator decisions (`md`-to-`lg` band and `DS-B01`/`DS-B03` scope). One low-severity STE sentence-length finding remains in the newly rewritten DS-O05 bullet in `server-errors-and-dialogs.md`; no high or medium finding is open.

Findings:
- id: F1
  severity: low
  rule: STE-6
  path: .agents/skills/frontend-forms/references/server-errors-and-dialogs.md:110-111
  evidence: Lines 110–111 read `When it is true and the user presses Escape, X, or "Batal", open a \`ConfirmDialog\` "Buang isian?" with the verb "Buang".` This procedural sentence has 21 words, exceeding the 20-word maximum in `docs/conventions/writing-standard.md` Rule 6.
  fix: Shorten to 19 words while keeping the article and condition-first order: `When dirty and the user presses Escape, X, or "Batal", open a \`ConfirmDialog\` "Buang isian?" with the verb "Buang".`

Round-1 check:
- F1: fixed — `form-hook.md:60` replaces `Target (DS-T04):` with `Rule (DS-T04):`, covers new wrappers/custom labels with `no uppercase` and `no tracking-*`, and marks existing `*Form` wrappers as Known Deviation.
- F2: fixed — `server-errors-and-dialogs.md:113` removes `Ask before you add the first one.` from the DS-O05 dialog bullet and keeps the Known Deviation note.
- F3: fixed — `server-errors-and-dialogs.md:107-112` puts the `form.formState.isDirty` condition first, specifies `e.preventDefault()` in the `onInteractOutside` prop of `DialogContent`, and removes the ambiguous `"Skip it"` phrasing.
- F4: fixed — `components.md:115-123` scopes the inline filter row to `from lg` and adds the below-`lg` DS-L08 pointer (filter `Sheet` with `"Terapkan"`, 44 px targets, 16 px input text, and sticky bottom action bar on a phone below `md`).
- F5: fixed — `design-tokens.md:80-81` scopes `h-9 text-xs` to desktop filters (`from lg`) and adds the below-`lg` DS-L08 target and input-text rule.

Coverage: Checked the full round-2 delta [delta-be7fc9ed-s3.diff](file:///tmp/fiori-rules/delta-be7fc9ed-s3.diff); round-1 findings and coordinator dispositions in [2026-12-24-fiori-responsive-rules-design-r1.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fiori-responsive-rules-design-r1.md); plan user decisions in [2026-12-24-fiori-responsive-rules.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fiori-responsive-rules.md); surrounding context in all four changed files ([form-hook.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-forms/references/form-hook.md), [server-errors-and-dialogs.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-forms/references/server-errors-and-dialogs.md), [components.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-ui/references/components.md), [design-tokens.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-ui/references/design-tokens.md)); consistency check of the two unchanged slice-s3 files ([form-component.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-forms/references/form-component.md), [frontend-ui/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-ui/SKILL.md)) against the coordinator decisions; and cross-references in [DESIGN.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md), [responsive.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/responsive.md), and [writing-standard.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md). Verified all added and edited English sentences for STE word limits and rule alignment.
Limitations: No shell commands were executed per the tool rule, so `git` commit ancestry (`281a61b2..be7fc9ed`) and automated scripts could not be run; review scope was limited to slice s3's round-2 delta and direct context.

# DESIGN review r1: fiori-responsive-rules

Reviewed commit: 281a61b2 · Base: e31ea8d3 · Stage: DESIGN (workflow-docs review)
Reviewer: AGY CLI 1.6.3, model `gemini-4-neon-high` (effort high is part of the model id), `--mode plan --sandbox`
Slices: s1 docs (5 files), s2 frontend-design (9 files), s3 frontend-forms + frontend-ui (6 files)
Write probe on AGY 1.6.3 (L070, observed 2026-12-24): `--mode plan --sandbox` auto-denied `write_file` and a shell write; no file was created.

Verdict: REVISE (s1, s2, s3). No high finding. All findings accepted.

## Dispositions

- s1 F1–F8: accepted. F4 resolved with this coordinator decision inside the approved R-merge: between `md` and `lg`, filters sit in a `Sheet` with "Terapkan", targets are 44px, input text is 16px; a table stays when it fits its container without sideways scroll after dropping low-priority columns, else object-cell cards; list and detail open one after the other; the primary action stays in the header. The bottom action bar is for a phone (below `md`) only. F5 resolved: among save, create, and send actions only "Simpan" uses `success`; a DS-B03 decision pair keeps `success` / `destructive`.
- s2 F1–F9: accepted. F2 and F3 follow the s1 F4 decision. F4 follows the s1 F5 decision.
- s3 F1–F5: accepted.

Candidate lessons: AGY 1.6.3 model ids carry the effort, and `--effort` with a suffixed id fails (transports.md row); a new responsive rule must cite its exception in each sibling rule (DS-F02, DS-B02, layout patterns) and in each skill twin.


## Reviewer reply, slice s1

Verdict: REVISE
Summary: The slice captures the user decisions of 2026-12-24 and all WCAG 2.x contrast ratios match the stated hex values, but five medium contradictions and ambiguities remain across `docs/DESIGN.md`, `docs/design.rules.json`, and `docs/architecture/0028-responsive-fiori-merge.md`. Fixing the stale contrast note, the `DS-T04` severity mismatch, the unresolved `DS-L08` conflicts, the `md`–`lg` tablet ambiguity, and the `DS-B01`/`DS-B03` scope boundary will make the rules unambiguous.

Findings:
- id: F1
  severity: medium
  rule: DS-A01
  path: docs/DESIGN.md:887-888
  evidence: The table at `docs/DESIGN.md:879-880` sets `--input` (`#6892AE`) and `--ring` (`#5E93B4`) to `3.12:1 on background (needs ≥ 3:1; target ≥ 3.1:1 for margin)`. The bullet directly below (`docs/DESIGN.md:887-888`) still states: `The --input and --ring values are about 3.0:1 on background. They pass, with almost no margin.` This contradicts the updated table values from the T3 margin bump.
  fix: Update `docs/DESIGN.md:887-888` to match the 3.12:1 target ratio and ~0.12 margin on `background`, and put the condition before the instruction (`If a neighbor token changes, re-run the script.`).

- id: F2
  severity: medium
  rule: DS-T04
  path: docs/design.rules.json:103
  evidence: `docs/DESIGN.md:286` states `A label MUST NOT use uppercase or tracking-*.`, and `docs/DESIGN.md:574-575` defines `MUST` and `MUST NOT` as blocking (`error`). Every other `MUST`/`MUST NOT` rule in `docs/design.rules.json` uses `"severity": "error"`, but `DS-T04` at `docs/design.rules.json:103` uses `"severity": "warning"`.
  fix: Change `"severity"` on `DS-T04` at `docs/design.rules.json:103` from `"warning"` to `"error"`.

- id: F3
  severity: medium
  rule: DS-L08
  path: docs/DESIGN.md:504
  evidence: Three existing sections in `docs/DESIGN.md` (and `docs/design.rules.json`) still contradict `DS-L08` (`docs/DESIGN.md:332-355`): (1) `docs/DESIGN.md:504` (`List header with category and status tabs`) says `Move it below the description on narrow screens` for the primary action, directly contradicting `DS-L08` (`docs/DESIGN.md:347-348`: sticky bottom action bar on a phone); (2) `docs/DESIGN.md:297-304` (`Layout → Filter row`) specifies inline filters with `h-9 text-xs` and header create action without scoping to `from lg`; (3) `DS-F02` (`docs/DESIGN.md:588-591`, `docs/design.rules.json:324`) and `DS-B02` (`docs/DESIGN.md:664-665`, `docs/design.rules.json:468`) keep unconditional `MUST` wording without citing the `DS-L08` phone/below-`lg` exception, unlike `DS-G01` and `DS-L07`.
  fix: Update `docs/DESIGN.md:504` and `docs/DESIGN.md:297-304` to reference `DS-L08` below `lg` / on a phone, and add the `DS-L08` exception note to `DS-F02` and `DS-B02` in both `docs/DESIGN.md` and `docs/design.rules.json`.

- id: F4
  severity: medium
  rule: DS-L08
  path: docs/DESIGN.md:334-350
  evidence: `docs/architecture/0028-responsive-fiori-merge.md:8` cites `Wide tables scroll sideways at 768px` and line 64 requires checking at `768`, and `DS-L08` opens with `Below lg, a screen MUST follow the Fiori Android interaction patterns`. However, `DS-L08` (`docs/DESIGN.md:340-350`, `docs/design.rules.json:300`) and `ADR 0028:16-22` scope object-cell cards (`below md`), sequential list-detail (`on a phone`), and the sticky bottom action bar (`on a phone`) only to phones, while scoping filter `Sheet`, 44px targets, and 16px input text to `below lg`. Neither document states what a list report, list-detail, or primary action does in the `md`–`lg` tablet band (768px–1023px), allowing two conflicting readings.
  fix: State the explicit `md` to `< lg` (768px–1023px) rule in `DS-L08` (`docs/DESIGN.md`, `docs/design.rules.json`) and `ADR 0028` §Decision item 3 (whether `md`–`lg` uses object-cell cards or a fitting table, and where list-detail and the primary action sit at that width).

- id: F5
  severity: medium
  rule: DS-B01
  path: docs/DESIGN.md:659-663
  evidence: `DS-B01` (`docs/DESIGN.md:659-663`, `docs/design.rules.json:460`) states `only the save action "Simpan" (saving changes to an existing object or settings) uses the success variant`. Directly below, `DS-B03` (`docs/DESIGN.md:675-677`, `docs/design.rules.json:476`) states `A semantic button variant (success, destructive, warning) MUST carry its meaning only. A decision pair such as "Setujui" / "Tolak" has no other primary action beside it.` An agent cannot tell whether positive decision buttons under `DS-B03` (such as "Setujui") may still use `success` or are now banned by `DS-B01`.
  fix: Clarify `DS-B01` in `docs/DESIGN.md` and `docs/design.rules.json` to state either that `DS-B03` positive decision pairs still allow `success`, or update `DS-B03` if `success` is restricted exclusively to "Simpan".

- id: F6
  severity: low
  rule: -
  path: docs/DESIGN.md:874-875
  evidence: `docs/DESIGN.md:874-875` states: `The target value is the lightest value in the same hue family that reaches the ratio.` In `docs/architecture/0028-responsive-fiori-merge.md:158`, `--sidebar-accent` walks lightness upward (`walk(sidebarAccent, 1, ...)`) on dark `--sidebar` `#19293B`, making `#82ACC5` the darkest passing value (closest to `#6F9FBC`), not the lightest.
  fix: Change `docs/DESIGN.md:874-875` to `Each target value is the value closest to the current token, in the same hue family, that reaches the target ratio.`

- id: F7
  severity: low
  rule: -
  path: docs/DESIGN.md:858
  evidence: `docs/DESIGN.md:858`, `docs/DESIGN.md:962`, and `docs/DESIGN.md:963` introduce the term `the foundation branch`, whereas `docs/DESIGN.md:869`, `docs/architecture/0028-responsive-fiori-merge.md:63`, and `docs/plans/2026-12-24-fiori-responsive-rules.md:19` call it `a later approved feature/ branch`. `docs/DESIGN.md:939` already uses `foundation` for the historical `refactor/drp-foundation` branch, violating `docs/conventions/writing-standard.md` Rules 1–2 (one term per meaning).
  fix: Replace `the foundation branch` at `docs/DESIGN.md:858,962,963` with `a later approved feature/ branch`.

- id: F8
  severity: low
  rule: -
  path: docs/design.rules.json:300
  evidence: Two added English sentences in `docs/design.rules.json` exceed the 25-word descriptive limit (`docs/conventions/writing-standard.md` Rule 7): `DS-L08` (`docs/design.rules.json:300`) has a 62-word sentence (`"Below lg: object-cell cards ... and 16px input text."`), and `DS-O05` (`docs/design.rules.json:444`) has a 39-word sentence (`"A dialog with a dirty free-text field ... skip it when nothing changed."`).
  fix: Split the semicolon-chained clauses in `docs/design.rules.json:300` and `docs/design.rules.json:444` into separate sentences of 25 words or fewer.

Coverage: Checked `/tmp/fiori-rules/review-281a61b2-s1.diff` in full; all 5 slice files (`docs/DESIGN.md`, `docs/architecture/0028-responsive-fiori-merge.md`, `docs/architecture/README.md`, `docs/design.rules.json`, `docs/plans/2026-12-24-fiori-responsive-rules.md`); references `AGENTS.md`, `docs/conventions/writing-standard.md`, `docs/product-context.md`, `.design-config.ts`, `apps/web/src/styles.css`, `.agents/skills/frontend-design/SKILL.md`, `.agents/skills/frontend-design/references/responsive.md`, and `/Users/mandalika/.agents/skills/sap-fiori/` (`SKILL.md`, `references/web/responsive.md`, `references/web/guide.md`, `references/mobile/platforms.md`, `references/stack-mapping.md`). Verified all 72 rule IDs in `docs/design.rules.json` against `docs/DESIGN.md` and `.design-config.ts`, checked all added English sentences against ASD-STE100 word limits, verified all light token hex values against `apps/web/src/styles.css`, and independently recomputed the WCAG 2.x relative luminance contrast ratios for current and target hex values (`#B8CCD9`, `#6F9FBC`, `#C0392B`, `#6892AE`, `#5E93B4`, `#B23528`, `#82ACC5`, `#526B7C`, `#EDF4F8` at `/55` and on `bg-sidebar-accent/15`).
Limitations: Shell execution was prohibited, so git commit hashes cited in `ADR 0028` (`2378d43b`) and the plan ledger (`e31ea8d3`, `6da4385e`, `b819906b`, `505fe0e0`, `281a61b2`) could not be verified via `git`, and `contrast.ts` could not be executed with `bun` (ratios were verified manually using the WCAG 2.x formula instead). Files outside slice s1 (slices s2 and s3) were not reviewed.

## Reviewer reply, slice s2

Verdict: REVISE
Summary: Slice s2 aligns most of `frontend-design` with the four 2026-12-24 user decisions, but it introduces four medium contradictions or ambiguities across the skill files. Specifically, `visual-alignment.md` contradicts itself on 44 px touch targets and omits items `SKILL.md` claims it covers, the `success` button rule contradicts the decision-pair row in the same table, and breakpoint rules for the sticky bottom action bar and phone/tablet tables conflict across files.

Findings:
- id: F1
  severity: medium
  rule: DS-L08, DS-T04
  path: .agents/skills/frontend-design/references/visual-alignment.md:83
  evidence: Line 83 states `| Cozy (touch) | Touch target 44 px | No rule |`, which directly contradicts lines 92-93 (`Below \`lg\` this is binding through DS-L08`). In addition, `.agents/skills/frontend-design/SKILL.md:136-143` states that `references/visual-alignment.md` puts the form label (`DS-T04`) in `Binding now` and the contrast token values of `docs/DESIGN.md` → `Accessibility targets` in `Target, not binding`, but `visual-alignment.md` omits `DS-T04` from `## Binding now` (lines 17-75, keeping it only at line 101 under `## Target`) and omits `Accessibility targets (target)` completely.
  fix: Update line 83 of `visual-alignment.md` to reflect that 44 px targets are binding below `lg` (DS-L08, Known Deviation on existing primitives). Add `DS-T04` to `## Binding now` and add an `Accessibility targets` entry under `## Target (not binding yet)` pointing to `docs/DESIGN.md` → `Accessibility targets (target)`. Also update `SKILL.md:142` to cite the exact heading `Accessibility targets (target)`.

- id: F2
  severity: medium
  rule: DS-L08, DS-F02, DS-B02
  path: .agents/skills/frontend-design/references/component-map.md:19
  evidence: Breakpoint scope for the sticky bottom action bar conflicts across files. `docs/DESIGN.md:336,342` (DS-L08) defines phone as `below md` and places the sticky bottom action bar `on a phone`. However, `component-map.md:19` labels `Bottom action bar (phone)` as `Below lg (DS-L08)` (while line 17 marks phone list as `Below md`), `actions-and-messages.md:40` mixes both in one sentence (`Below \`lg\`, the primary action of a page sits in a sticky bottom action bar on a phone`), `responsive.md:36` says `on a phone` without stating placement between `md` and `lg`, and `responsive.md:59` (under `What changes below lg`) omits `on a phone` entirely. Meanwhile, `floorplans.md:38-39` still tells agents to place the list report primary action beside the title without noting the DS-L08 exception (unlike line 40 right below it).
  fix: State one consistent breakpoint everywhere: specify `below md` (phone) for the sticky bottom action bar if it follows `on a phone` in DS-L08, and explicitly state where the primary action sits from `md` to `lg` (beside the title / footer as on desktop), or align all references to `below lg` if intended for tablet too. Add the DS-L08 exception to `floorplans.md:38-39` and align `component-map.md:18-19` column 1 labels with their stated breakpoints.

- id: F3
  severity: medium
  rule: DS-L08, DS-L05
  path: .agents/skills/frontend-design/references/list-and-table.md:117-119
  evidence: Line 117 still instructs `- Plan about 8 columns at full width, 3 to 5 in a narrow panel, and 1 or 2 on a phone.`, while lines 118-119 immediately say `On a phone (below \`md\`), show object-cell cards instead of a wide table (\`responsive.md\`, DS-L08). Keep the identifier and the key attribute. Drop low-priority columns first.`, conflating object-cell cards with dropping table columns on a phone. Furthermore, `responsive.md:34` says `Between \`md\` and \`lg\`, keep the table only when it fits its container without a sideways page scroll (DS-L05)`: this conflates container fit (no internal table scroll) with page-level horizontal scroll (`DS-L05` permits container scroll, `responsive.md:79-80`) and does not say what to render when the table does not fit between `md` and `lg`.
  fix: Update `list-and-table.md:117-119` to separate phone cards (`below md`, showing identifier, key attribute, and status) from narrow tables (`md` to `lg` or narrow panels, where low-priority columns drop first). In `responsive.md:34`, state unambiguously whether a table between `md` and `lg` must fit without horizontal scroll inside its container (and specify the fallback: drop low-priority columns or switch to cards).

- id: F4
  severity: medium
  rule: DS-B01, DS-B03
  path: .agents/skills/frontend-design/references/actions-and-messages.md:30
  evidence: In the Emphasis table, line 30 states `**Ticketing:** \`success\` only for "Simpan" (changes to an existing object or settings)`, while line 35 in the same table states `| Decision pair: "Setujui" / "Tolak" | \`success\` / \`destructive\`, with no other primary beside them |`. The same unqualified claim appears at `SKILL.md:112` (`Only "Simpan" uses \`success\`.`) and `object-and-form.md:140` (`only the "Simpan" button uses the \`success\` variant`).
  fix: Scope the DS-B01 statement in `actions-and-messages.md:30`, `SKILL.md:112`, and `object-and-form.md:140` so it does not contradict DS-B03: among primary save, create, and send actions, only `"Simpan"` uses `success`; an approval decision pair (`"Setujui"` / `"Tolak"`) uses `success` / `destructive` per DS-B03.

- id: F5
  severity: low
  rule: STE-6, STE-8, DS-N04
  path: .agents/skills/frontend-design/references/responsive.md:69-70
  evidence: Lines 69-70 form a 25-word procedural sentence (`Apply DS-O05 at every width: a dialog with a dirty free-text field asks "Buang isian?" on Escape, X, or "Batal", and ignores an outside click.`), exceeding the 20-word procedural limit in `docs/conventions/writing-standard.md` Rule 6. In addition, lines 9-10 (`Compose them from \`Card\`, \`Sheet\`, and \`Button\`, and move the part to \`components/\` on its second use (DS-N04, \`docs/conventions/discovery.md\` §4).`) combine two non-simultaneous instructions in one sentence (Rule 8) and name `components/` instead of `components/ui/` (which both cited sources DS-N04 and `docs/conventions/discovery.md` §4 require). Line 88 (`2. List: filter, pick a result that is not the first, open its detail, go back.`) also chains four sequential actions in one sentence (Rule 8).
  fix: Split lines 69-70 into two sentences (e.g., `Apply DS-O05 at every width. A dialog with a dirty free-text field ignores an outside click and asks "Buang isian?" on Escape, X, or "Batal".`). Split lines 9-10 into two sentences and change `components/` to `components/ui/`. Split step 2 at line 88 into short single-instruction sentences.

- id: F6
  severity: low
  rule: STE-1, STE-2
  path: .agents/skills/frontend-design/references/responsive.md:45
  evidence: Line 45 says `Keep the same data source, terms, and grants as the table.` The word `grants` is copied from the external `sap-fiori` skill (`SKILL.md:20`) rather than Ticketing terminology (`permissions` / `permission keys` in `docs/product-context.md`, `AGENTS.md`, and the rest of `frontend-design`).
  fix: Replace `grants` with `permissions`.

- id: F7
  severity: low
  rule: DS-F02, DS-O05
  path: .agents/skills/frontend-design/references/responsive.md:35
  evidence: Two minor ambiguities in `responsive.md`: (1) Under `### List report and worklist` (lines 30-35), the `Filters` row specifies `Filter row` from `lg` without noting that a worklist has no filter row (`DS-F02`). (2) Step 4 of `Verify a screen` (lines 92-93) says `4. Form: type into a free-text field, resize, and check that the text and errors stay. Press Escape and check "Buang isian?".`, but by `DS-O05` only a form dialog asks `"Buang isian?"` on Escape (a page form asks `"Buang perubahan?"` on `"Batal"`).
  fix: Note `(list report only; a worklist has no filter row, DS-F02)` in the `Filters` row at line 35, and change `Form:` to `Form dialog:` (or separate page form vs dialog checks) at lines 92-93.

- id: F8
  severity: low
  rule: DS-O05
  path: .agents/skills/frontend-design/references/actions-and-messages.md:110
  evidence: Under `## Confirmation`, line 110 still lists only `- Confirm before a long page form loses unsaved changes (\`object-and-form.md\`).` and omits the `DS-O05` confirmation (`"Buang isian?"`) for a dialog with a dirty free-text field.
  fix: Add a bullet under `## Confirmation` noting that a dialog with a dirty free-text field asks `"Buang isian?"` on Escape, X, or `"Batal"` (DS-O05, `object-and-form.md`).

- id: F9
  severity: low
  rule: DS-T04, DS-W02
  path: .agents/skills/frontend-design/references/object-and-form.md:56
  evidence: Line 46 (added in this slice) states `A label is sentence case, 12 px or more, no uppercase (DS-T04).`, while line 56 ten lines below still gives a title-case field label example: `"Jumlah / Satuan"`.
  fix: Change `"Jumlah / Satuan"` to `"Jumlah / satuan"`.

Coverage: Read and checked `/Users/mandalika/Documents/Mandalika/ticketing/AGENTS.md` (Communication rules, Writing standard, Frontend rules, Docs, Open decisions), `/Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md`, `/Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fiori-responsive-rules.md`, `/tmp/fiori-rules/review-281a61b2-s2.diff`, `/Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md` (all sections including DS-T04, DS-L07, DS-L08, DS-G01, DS-F02, DS-B01, DS-B02, DS-O05, DS-W02, Accessibility targets, Known Deviations), `/Users/mandalika/Documents/Mandalika/ticketing/docs/design.rules.json`, `/Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/0028-responsive-fiori-merge.md`, `/Users/mandalika/Documents/Mandalika/ticketing/docs/product-context.md`, `/Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/discovery.md`, `/Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/styles.css`, `/Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-forms/references/server-errors-and-dialogs.md`, `/Users/mandalika/.agents/skills/sap-fiori/SKILL.md`, and all 9 files in slice s2 under `/Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/` (`SKILL.md` and `references/{actions-and-messages,component-map,floorplans,list-and-table,object-and-form,responsive,ux-writing,visual-alignment}.md`). Verified all cross-file references, rule IDs, alignment with the four 2026-12-24 user decisions, terminology, and STE word counts on all added English sentences.
Limitations: No shell commands were run per the tool rule; slices s1 and s3 of commit `281a61b2` were out of scope and not reviewed. Slice s2 contains no hex token values or WCAG contrast ratios directly (those live in `docs/DESIGN.md` and ADR 0028, outside this slice), so contrast math was not recalculated in a runtime script.

## Reviewer reply, slice s3

Verdict: REVISE
Summary: Slice s3 has two medium contradictions with `docs/DESIGN.md` and `frontend-design`: `form-hook.md` labels the binding rule DS-T04 as a "Target", and `server-errors-and-dialogs.md` adds an unapproved ask-first gate to the DS-O05 dialog guard. Three low findings cover an ambiguous `onInteractOutside` / `isDirty` instruction in `server-errors-and-dialogs.md` and unscoped desktop filter sizing in `components.md` and `design-tokens.md`. All other diff hunks (`form-component.md`, `frontend-ui/SKILL.md`, and the DS-B01 / DS-T04 table rows) align with the four settled user decisions and the actual form wrappers.

Findings:
- id: F1
  severity: medium
  rule: DS-T04
  path: .agents/skills/frontend-forms/references/form-hook.md:60
  evidence: Line 60 reads `Target (DS-T04): every wrapper renders label in sentence case with text-xs font-semibold text-muted-foreground, no uppercase.` In `docs/DESIGN.md:839-845`, `docs/DESIGN.md:861-866`, and `.agents/skills/frontend-design/SKILL.md:136-141`, "Target" is a reserved term for unimplemented, non-binding items with no `DS-xxx` ID (`"Do not apply a target in a feature file"`). Both `docs/DESIGN.md:284-287` and `.agents/skills/frontend-design/SKILL.md:136-137` classify DS-T04 as **Binding now**, with only the existing shared `*Form` wrappers listed as a Known Deviation (`docs/DESIGN.md:953`). Calling DS-T04 a `Target` contradicts those files, violates `docs/conventions/writing-standard.md` Rule 1 (one term for one meaning), and lets an agent misread DS-T04 as not yet binding for new wrappers or custom labels.
  fix: Replace `Target (DS-T04):` with `Rule (DS-T04):` (or `Binding (DS-T04):`), and state that new wrappers and custom labels render sentence case with `text-xs font-semibold text-muted-foreground`, no `uppercase`, and no `tracking-*`, while the existing `*Form` wrappers still render `text-[10px] font-extrabold uppercase` (Known Deviation).

- id: F2
  severity: medium
  rule: DS-O05
  path: .agents/skills/frontend-forms/references/server-errors-and-dialogs.md:109-110
  evidence: Lines 109–110 add `No dialog has this guard yet. Ask before you add the first one.` to the DS-O05 dialog-guard bullet. By contrast, `docs/DESIGN.md:648-650` (`"ask the user before the first page guard is added"`), `docs/design.rules.json:446` (`"ask the user before the first page guard is added"`), and `.agents/skills/frontend-design/references/object-and-form.md:154-155` (`"Ask the user before you add the first page guard."`) restrict the ask-first gate strictly to the `useBlocker` page guard. Plan Decision 4 already settled the dialog guard as a binding `MUST` rule.
  fix: Remove `Ask before you add the first one.` from line 110; keep `No dialog has this guard yet (Known Deviation in docs/DESIGN.md).` so agents implement the DS-O05 dialog guard directly on new or touched free-text dialogs.

- id: F3
  severity: low
  rule: DS-O05
  path: .agents/skills/frontend-forms/references/server-errors-and-dialogs.md:107-109
  evidence: Lines 107–109 state `A dialog with a dirty free-text field (textarea or long text) has its own guard (DS-O05): set onInteractOutside to preventDefault(). On Escape, X, or "Batal", open a ConfirmDialog "Buang isian?" with the verb "Buang". Skip it when form.formState.isDirty is false.` First, `"Skip it"` immediately follows the `ConfirmDialog` sentence, so it can be read two ways: either block outside clicks even when the form is clean (contradicting DS-O05's `"dirty free-text field"` condition) or gate `onInteractOutside` on `isDirty` too. Second, `onInteractOutside` is a callback prop on `DialogContent` (`apps/web/src/components/ui/dialog.tsx:46,94`), not `Dialog`, and expects a handler calling `e.preventDefault()`, not `preventDefault()` directly. Third, the condition in `Skip it when form.formState.isDirty is false.` follows the instruction (`docs/conventions/writing-standard.md` Rule 11).
  fix: Rewrite with condition first and explicit `DialogContent` gating, e.g. `For a dialog with a free-text field (textarea or long text), guard unsaved input (DS-O05). When form.formState.isDirty is true, call e.preventDefault() in DialogContent onInteractOutside. On Escape, X, or "Batal" while dirty, open a ConfirmDialog "Buang isian?" with the verb "Buang". When form.formState.isDirty is false, close without asking.`

- id: F4
  severity: low
  rule: DS-L08
  path: .agents/skills/frontend-ui/references/components.md:117-121
  evidence: Lines 117–121 prescribe an inline filter row with `flex-col ... md:flex-row`, filter surfaces at `h-9 text-xs` (36px height, 12px text), and the header create action (`size="sm"` at line 112) without scoping them to desktop (`from lg`) or referencing DS-L08. Below `lg`, DS-L08 (`docs/DESIGN.md:332-357`, ADR 0028) moves non-search filters into a `Sheet` applied with `"Terapkan"`, places the primary action in a sticky bottom action bar on a phone, and requires 44px+ touch targets and 16px input text. While `.agents/skills/frontend-ui/SKILL.md:35-36` points to DS-L08, `components.md` presents desktop classes as all-width defaults.
  fix: Scope lines 117–121 to `from lg` (desktop) and add a one-line pointer: `Below lg, follow DS-L08 (frontend-design → references/responsive.md): filters in a Sheet with "Terapkan", 44px touch targets, 16px input text, and a sticky bottom action bar on a phone.`

- id: F5
  severity: low
  rule: DS-L08
  path: .agents/skills/frontend-ui/references/design-tokens.md:80
  evidence: Line 80 states `Inputs and buttons: shadcn default rounded-md; filters use h-9 text-xs.` without scoping `h-9 text-xs` (36px height, 12px font) to `from lg`, which conflicts with DS-L08's 44px+ touch-target and 16px input-text requirement below `lg` (`docs/DESIGN.md:351`, ADR 0028).
  fix: Qualify line 80 for desktop widths, e.g. `Inputs and buttons: shadcn default rounded-md; desktop filters (from lg) use h-9 text-xs (below lg, follow DS-L08: 44px touch targets and 16px input text).`

Coverage: Checked diff [review-281a61b2-s3.diff](file:///tmp/fiori-rules/review-281a61b2-s3.diff) and all six slice files in full: [form-component.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-forms/references/form-component.md), [form-hook.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-forms/references/form-hook.md), [server-errors-and-dialogs.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-forms/references/server-errors-and-dialogs.md), [frontend-ui/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-ui/SKILL.md), [components.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-ui/references/components.md), and [design-tokens.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-ui/references/design-tokens.md). Cross-checked against [AGENTS.md](file:///Users/mandalika/Documents/Mandalika/ticketing/AGENTS.md), [writing-standard.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md), [2026-12-24-fiori-responsive-rules.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fiori-responsive-rules.md), [DESIGN.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md), [design.rules.json](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/design.rules.json), [0028-responsive-fiori-merge.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/0028-responsive-fiori-merge.md), [frontend-design/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/SKILL.md), [responsive.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/responsive.md), [actions-and-messages.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/actions-and-messages.md), [object-and-form.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/object-and-form.md), [frontend-forms/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-forms/SKILL.md), [styles.css](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/styles.css), [__root.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/app/__root.tsx), [dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/dialog.tsx), [dialog.confirm.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/dialog/dialog.confirm.tsx), and the form wrappers in `apps/web/src/components/ui/form/` ([main.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/main.tsx), [input.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/input.tsx), [select.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/select.tsx), [text.area.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/text.area.tsx), [date-picker.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/date-picker.tsx), [checkbox.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/checkbox.tsx), [multi.select.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/multi.select.tsx), [slider.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/slider.tsx), [createable.combobox.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/createable.combobox.tsx)). Verified sentence lengths and ASD-STE100 rules on all added lines, verified palette hex values in `design-tokens.md` against `styles.css`, and analytically spot-checked WCAG 2.x relative luminance ratios in `docs/DESIGN.md` Accessibility targets (`#6892AE`, `#5E93B4`, `#526B7C`, `#82ACC5` vs `#FFFFFF`, `#F5F8FA`, `#19293B`).

Limitations: No shell commands were run per the tool rule, so `git` state beyond the checked-out files and the `contrast.ts` script were not executed (WCAG 2.x luminance ratios were verified analytically by hand; `design-tokens.md` itself lists hex values only, with no ratios). Files outside slice s3 (such as `docs/DESIGN.md` and `frontend-forms/SKILL.md`) were read as references only and were not reviewed for standalone findings.

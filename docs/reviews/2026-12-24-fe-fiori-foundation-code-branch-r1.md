# CODE review r1: fe-fiori-foundation, whole branch (O7)

Reviewed commit: f51a4801 · Base: 240432a2 (dev) · Stage: CODE whole branch, round 1; also the workflow-docs review of the skill changes (flow §2.0)
Reviewer: AGY CLI 1.6.3, model `gemini-4-neon-high`, `--mode plan --sandbox`, one new session per slice
Scope: `apps/web` equals the approved track commit a39c5219 ([code fe r2](2026-12-24-fe-fiori-foundation-code-fe-r2.md)); `git diff a39c5219..f51a4801 -- apps/ packages/` is empty. Slices: W1 (8 skill files), W2 (DESIGN.md, design.rules.json, ADR 0028, 6 module `ui.md`), W3 (lessons L232–L236 and index, the plan after PLAN r2). Diffs: `/tmp/fe-fiori/branch-r1/review-f51a4801-W<n>.diff`

Verdict: REVISE. W1 REVISE (3 medium, 2 low), W2 REVISE (3 medium, 3 low), W3 APPROVED (6 low).

## Dispositions

Fix owner: ARC (this session); the files are docs and skills.

- W1 F1 (medium): accepted. `visual-alignment.md` → `## Accessibility targets (implemented)` now sits before `## Target (not binding yet)`.
- W1 F2 (medium): accepted. The `Small text` row names `FormLabel` `text-xs` (DS-T04).
- W1 F3 (medium): accepted. The DS-C08 status surface line names `text-destructive-text` for `destructive`.
- W1 F4 (low): accepted. The L055 line in `feature-plan/SKILL.md` has 18 words.
- W1 F5 (low): accepted. `server-errors-and-dialogs.md` documents the hook contract and its returned keys.
- W2 F1 (medium): accepted. The dark draft table keeps its dark contrast notes; the light ratios stay in Accessibility targets.
- W2 F2 (medium): accepted. `Target selesai (WIB)` and `Target selesai` in the assign, reassign, and change dialog rows. Display and history labels stay title case (lines 438, 472).
- W2 F3 (medium): accepted. The Accessibility targets note says the script checks `card` and `background` only; the `muted` ratios come from the ADR amendment.
- W2 F4 (low): accepted. The `Minimum text size` cell drops form labels.
- W2 F5, F6 (low): accepted. Holiday row 91 and ticket edit dialog lines 177, 179.
- W3 F1 (low): accepted. Lesson titles L232–L236 are the rule in five words or fewer.
- W3 F2 (low): accepted. Ledger stages `visual` → `verify`; `fix` and `hand-off` → `task`.
- W3 F3 (low): accepted. Every `this commit` placeholder names its SHA.
- W3 F4 (low): rejected. `grep -n "bg-muted/50" apps/web/src/features/ticket/components/queue/queue-filters.tsx` prints line 84.
- W3 F5 (low): accepted. The r1 ledger row says 7 low accepted.
- W3 F6 (low): accepted. The plan names `~/.codex`, not the local home path. Review records keep the reviewer replies verbatim.

QA black box findings of the same head, sent to the fe worker in the same batch: Q1 (`TabsContent` focus not visible, WCAG 2.4.7) and Q2 (selected "Cari menu" context line 3.92:1).

Lessons: none new. W1 and W2 are record slips of T15 that the D12 list did not name. No lesson for them: the review caught them, and L233 already covers a rewrite that keeps old text.

## Reviewer reply W1

Verdict: REVISE
Summary: [Certain] Six of the eight skill files in slice W1 match the implemented code, `styles.css`, `sop-gate.yml`, `check-workflow.ts`, and `docs/lessons/README.md`. However, `.agents/skills/frontend-design/references/visual-alignment.md` has three medium contradictions (an implemented accessibility section left under `## Target (not binding yet)`, a stale `Minimum text size` row claiming form-label wrappers still await a future branch, and a `DS-C08` status-surface formula that omits `text-destructive-text`), plus two low findings in `feature-plan/SKILL.md` and `server-errors-and-dialogs.md`.

Findings:
- id: F1
  severity: medium
  rule: -
  path: .agents/skills/frontend-design/references/visual-alignment.md:87-99
  evidence: Line 94 (`### Accessibility targets`) remains nested under line 87 (`## Target (not binding yet)`), whose intro at lines 89–92 states: "These items need changes to `styles.css` and to shared primitives. A `feature/` branch makes those changes and makes the items binding... Until then, follow the current `DESIGN.md` values. Do not apply a target in a feature file on your own." Lines 96–97 directly contradict that parent section by stating: "The contrast token values for `--input`, `--ring`, destructive text on a tint, and the sidebar text are implemented." In `docs/DESIGN.md`, `## Accessibility targets` (line 890) sits outside `## Fiori Visual Alignment (target)` (line 873).
  fix: Move `### Accessibility targets` out of `## Target (not binding yet)` into the binding section above (or make it a top-level `## Accessibility contrast tokens` section before `## Target (not binding yet)`, and drop "(mapping only, no new token)" from line 17 if placed under `## Binding now`).
- id: F2
  severity: medium
  rule: DS-T04
  path: .agents/skills/frontend-design/references/visual-alignment.md:124
  evidence: The `Minimum text size` table's `Ticketing today` cell still states: `` `text-[9px]`, `text-[10px]`, `text-[11px]` in table headers, badges, metadata, form labels. The form label is decided: `text-xs`, sentence case (DS-T04); the wrappers change with a later approved `feature/` branch ``. This contradicts line 51 of the same file ("The shared `FormLabel` part of the `*Form` wrappers renders it."), the implemented `FormLabel` (`apps/web/src/components/ui/form/form-label.tsx:6-7`, `text-xs font-semibold text-muted-foreground`), and plan D12 (`docs/plans/2026-12-24-fe-fiori-foundation.md:464`).
  fix: Remove "form labels" from the `text-[9px]`/`text-[10px]`/`text-[11px]` list in line 124 and state that form labels are already `text-xs` via `FormLabel` (DS-T04).
- id: F3
  severity: medium
  rule: DS-C08
  path: .agents/skills/frontend-design/references/visual-alignment.md:29-30
  evidence: Under `### Semantic states (DS-C08)`, line 29 prescribes `- Status surface: border-<token>/25 bg-<token>/10 text-<token>.` with no exception for `destructive`. With `--destructive-text` (`#B23528`) now implemented (`apps/web/src/styles.css:21,67`), `docs/DESIGN.md:541` and `.agents/skills/frontend-ui/references/design-tokens.md:45` require `text-destructive-text` on `bg-destructive/10` (because `text-destructive` fails 4.5:1 on `background` and `muted`, `docs/DESIGN.md:900`). Following line 29 for the `Negative` row (`destructive`, line 23) violates BR3 and WCAG 4.5:1.
  fix: Add the destructive-tint note to line 29, e.g., `For destructive, use text-destructive-text on bg-destructive/10.`
- id: F4
  severity: low
  rule: writing-standard
  path: .agents/skills/feature-plan/SKILL.md:207-208
  evidence: The edited procedural sentence "Before you write the table, grep tests and screens outside the module for each renamed label, removed symbol, or changed token value." has 22 words, exceeding the 20-word maximum for procedural sentences in `docs/conventions/writing-standard.md` Rule 6.
  fix: Shorten to 20 words or fewer, e.g., "Before you write the table, grep external tests and screens for each renamed label, removed symbol, or changed token." (19 words).
- id: F5
  severity: low
  rule: DS-O05
  path: .agents/skills/frontend-forms/references/server-errors-and-dialogs.md:108-116
  evidence: Lines 108–110 introduce `useDiscardGuard` ("It takes `dirty`, `busy`, and `onClose`, and returns the handlers and the confirm element:"), but the sub-bullets at lines 111–115 still read as manual implementation commands ("call `e.preventDefault()` in the `onInteractOutside` prop", "open a `ConfirmDialog`") without naming the returned keys (`onOpenChange`, `onInteractOutside`, `onCancel`, `confirm`) or noting that the hook takes an options object `{ dirty, busy, onClose }` and that `onInteractOutside` also prevents dismissal while `busy` is true (`apps/web/src/components/ui/dialog/use-discard-guard.tsx:6-28`).
  fix: Rewrite lines 111–116 to document the hook contract: pass `{ dirty, busy, onClose }`, wire `onOpenChange` to `Dialog`, `onInteractOutside` to `DialogContent` (blocks outside clicks while `dirty` or `busy`), `onCancel` to "Batal", and render `{confirm}`.

Coverage:
- Diff: [review-f51a4801-W1.diff](file:///tmp/fe-fiori/branch-r1/review-f51a4801-W1.diff) (lines 1–186, complete).
- Slice W1 files (all 8 opened and read in full):
  - [branch-finish/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/branch-finish/SKILL.md) (lines 1–234; line 67 verified against 4 numbered checks and `sop-gate.yml`).
  - [feature-plan/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/feature-plan/SKILL.md) (lines 1–248; lines 115, 118, 207–209 verified against `docs/lessons/README.md` L055/L234/L235 and `writing-standard.md`).
  - [visual-alignment.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/visual-alignment.md) (lines 1–139; lines 29–30, 50–51, 87–99, 124 verified against `form-label.tsx`, `styles.css`, `docs/DESIGN.md`, and plan D12).
  - [server-errors-and-dialogs.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-forms/references/server-errors-and-dialogs.md) (lines 1–116; lines 77–78, 107–116 verified against `ticket-create-page.tsx`, `use-discard-guard.tsx`, and `reject-dialog.tsx`).
  - [frontend-ui/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-ui/SKILL.md) (lines 1–215; line 50 verified against L010 and `writing-standard.md`).
  - [design-tokens.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-ui/references/design-tokens.md) (lines 1–103; lines 25–27, 31, 45 verified against `styles.css`).
  - [review-loop.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/orchestrator/references/review-loop.md) (lines 1–104; lines 7–10, 55 verified against `roster.md` §2, L231, L233, and `writing-standard.md`).
  - [transports.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/orchestrator/references/transports.md) (lines 1–323; lines 192, 293 verified against L232, plan ledger O3 smoke test, and `writing-standard.md`).
- Source and reference files checked: [use-discard-guard.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/dialog/use-discard-guard.tsx), [styles.css](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/styles.css), [check-workflow.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/scripts/check-workflow.ts), [sop-gate.yml](file:///Users/mandalika/Documents/Mandalika/ticketing/.github/workflows/sop-gate.yml), [form-label.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/form-label.tsx), [input.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/input.tsx), [ticket-create-page.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/ticket-create-page.tsx), [reject-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/assignment/reject-dialog.tsx), [roster.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/orchestrator/references/roster.md), [writing-standard.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md), [docs/lessons/README.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/README.md), [docs/DESIGN.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md), [2026-12-24-fe-fiori-foundation.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fe-fiori-foundation.md), and [2026-12-24-fe-fiori-foundation-code-fe-r2.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-code-fe-r2.md).

Limitations:
- Read-only review per tool rules; no shell commands, tests, or gate scripts were executed (gate results at `f51a4801` rely on the orchestrator report).
- Requirements 2 and 3 (full diff review of `docs/DESIGN.md`, `docs/design.rules.json`, ADR 0028, individual lesson entry files, module `ui.md` files, and the plan diff after `d9b95f65`) belong to slices W2–W3 and were not included in `review-f51a4801-W1.diff`; `docs/DESIGN.md` and the plan were read only as cross-check context for W1.

## Reviewer reply W2

Verdict: REVISE
Summary: [Certain] The light token values, WCAG contrast ratios for `#5F8BA9` / `#558DB0`, the seven removed Known Deviation rows, the corrected DS-O05 row, the DS-F02 split, and the post-r2 plan updates (N4, N5, BR1, BR2, D1, T7, 7-column ledger) match the codebase. Three medium documentation contradictions remain in slice W2: `docs/DESIGN.md` overwrote dark-theme contrast notes with unlabeled light ratios and still tells readers to run ADR 0028's unchanged `contrast.ts` to reproduce `#5F8BA9` / `#558DB0`, and `docs/modules/ticket/assignment/ui.md` still writes `Target Selesai (WIB)` instead of the implemented `Target selesai (WIB)`.

Findings:
- id: F1
  severity: medium
  rule: -
  path: docs/DESIGN.md:838-844
  evidence: In `### Usulan token dark (draft)` (table `| Token | Light (sekarang) | Dark (usulan) | Catatan kontras |`), every other row records the dark-theme contrast (for example `--background` `#0F1A26` `fg 14.97:1`, `--primary` `#6F9FBC` `teks di card 5.65:1`). This diff replaced dark contrast notes (`--input` `#56788F` `di card 3.44:1`, `--sidebar-accent` `#6F9FBC` `6.50:1`) and filled `--ring` and `--destructive-text` with unlabeled light-theme ratios (`3.65:1 on card, 3.17:1 on muted`, `3.61:1 on card, 3.13:1 on muted`, `4.63:1 on bg-sidebar-accent/15`, `≥ 4.5:1 on card, background, and muted`), leaving wrong contrast notes next to the dark draft hex values `#56788F` and `#6F9FBC`.
  fix: Restore the dark-theme contrast notes in `Catatan kontras` (`--input`: `di card 3.44:1 (≥ 3:1 WCAG 1.4.11)`, `--ring`: blank, `--sidebar-accent`: `6.50:1`, `--destructive-text`: `dark belum dihitung` or blank) and keep light contrast notes in `## Accessibility targets`.

- id: F2
  severity: medium
  rule: DS-T04
  path: docs/modules/ticket/assignment/ui.md:225,232,401,416
  evidence: [assignment-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx#L348) renders `<legend className="text-xs font-semibold text-muted-foreground">Target selesai (WIB)</legend>` in sentence case. The diff updated `Target Mulai (WIB)` to `Target mulai (WIB)` at lines 224, 398, and 415 of [ui.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/modules/ticket/assignment/ui.md#L224-L232) and [ui.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/modules/ticket/assignment/ui.md#L398-L416), but left the adjacent label as `Target Selesai (WIB)` at lines 225, 401, and 416 (and `Target Selesai` at line 232, plus earlier assign/reassign dialog wireframes and tables at lines 155, 164, 180, and 189).
  fix: Change the form label rows and dialog wireframes from `Target Selesai (WIB)` to `Target selesai (WIB)` (and `Target Selesai` to `Target selesai` in the dialog element rows) to match `assignment-dialog.tsx:348`; keep `Target Selesai` on lines 433 and 472 where it documents display/history labels.

- id: F3
  severity: medium
  rule: -
  path: docs/DESIGN.md:890-892
  evidence: The updated `## Accessibility targets` note states "The ratios are **observed** with the WCAG 2.x relative luminance formula, using the script in [ADR 0028](architecture/0028-responsive-fiori-merge.md) → Appendix. Run `bun contrast.ts` to reproduce them." In [0028-responsive-fiori-merge.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/0028-responsive-fiori-merge.md#L153-L156), `contrast.ts` checks only `card` and `background` (`ratio(c, card) >= 3.1 && ratio(c, background) >= 3.1`), so running `bun contrast.ts` prints `--input #6892ae` (`3.33:1`, `3.12:1`) and `--ring #5e93b4` (`3.33:1`, `3.12:1`), not the implemented `#5F8BA9` (`3.65:1`, `3.17:1`) and `#558DB0` (`3.61:1`, `3.13:1`).
  fix: Clarify in `docs/DESIGN.md:890-892` that `#5F8BA9` and `#558DB0` use the same WCAG formula from ADR 0028 → Appendix with `muted` added to the `walk` predicate (matching ADR 0028's amendment wording), or add the `muted` check / amendment snippet to `contrast.ts`.

- id: F4
  severity: low
  rule: DS-T04
  path: docs/DESIGN.md:878
  evidence: The `Minimum text size` row of `## Fiori Visual Alignment (target)` still states in its `Today` cell: "`text-[9px]`, `text-[10px]`, `text-[11px]` in table headers, badges, metadata, and form labels (the label changes to DS-T04 with a later approved `feature/` branch)". Form labels now render `text-xs font-semibold` via [form-label.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/form-label.tsx#L7), and this commit removed the `DS-T04 form label` Known Deviation row.
  fix: Update the `Today` cell at `docs/DESIGN.md:878` to `` `text-[9px]`, `text-[10px]`, `text-[11px]` in table headers, badges, and metadata ``.

- id: F5
  severity: low
  rule: -
  path: docs/modules/holiday/ui.md:91
  evidence: On the changed `Tanggal selesai (date picker, optional)` row in [ui.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/modules/holiday/ui.md#L91), the description still references the old title-case label twice ("the picked Tanggal Mulai, or at the month of Tanggal Mulai"), contradicting `Tanggal mulai` on line 90, line 96, and [holiday-add-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/holiday/components/holiday-add-dialog.tsx#L60), and breaking `docs/conventions/writing-standard.md` rule 1 (same term in all locations).
  fix: Replace both `Tanggal Mulai` occurrences on `docs/modules/holiday/ui.md:91` with `Tanggal mulai`.

- id: F6
  severity: low
  rule: DS-O05
  path: docs/modules/ticket/ui.md:177-179
  evidence: In `### Edit ticket (dialog)` of [ui.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/modules/ticket/ui.md#L177-L179), line 177 still writes `the Jenis Permintaan field` (wireframe on line 165 and [ticket-fields.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/ticket-fields.tsx#L71) use `Jenis permintaan`), and line 179 still states `The dialog has no unsaved-change guard (DS-O05).`, which contradicts [ticket-edit-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/ticket-edit-dialog.tsx#L35) (`useDiscardGuard`) and the updated DS-O05 Known Deviation row in [DESIGN.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md#L971).
  fix: Change `Jenis Permintaan` to `Jenis permintaan` on line 177, and update line 179 to document the `useDiscardGuard` ("Buang isian?") discard guard.

Coverage:
- Diff: [review-f51a4801-W2.diff](file:///tmp/fe-fiori/branch-r1/review-f51a4801-W2.diff) (lines 1–431, complete).
- Writing standard: [writing-standard.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md) (lines 1–100, checked sentence length, active voice, and terminology on all changed English lines).
- Plan (post-r2 changes): [2026-12-24-fe-fiori-foundation.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fe-fiori-foundation.md) (full file read; audited BR1, BR2, D1 values, T7 Files cell, notes N4 and N5, and all post-`d9b95f65` ledger rows for 7-column format and claim accuracy).
- Slice files (all 9 opened):
  - [DESIGN.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md) (all 984 lines; checked YAML front matter, Overview, Token semantik table, Status badge snippet, DS-F02, Usulan token dark table, Fiori Visual Alignment, Accessibility targets, Known Deviations)
  - [design.rules.json](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/design.rules.json) (lines 1–150 and 280–530, including changed DS-F02 at line 324)
  - [0028-responsive-fiori-merge.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/0028-responsive-fiori-merge.md) (all 166 lines; verified WCAG 2.x luminance math for `#5F8BA9` and `#558DB0` against `card`, `background`, and `muted`, plus Mermaid label and Appendix script)
  - [category/ui.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/modules/category/ui.md) (lines 60–130)
  - [department/ui.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/modules/department/ui.md) (lines 100–170)
  - [holiday/ui.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/modules/holiday/ui.md) (lines 65–145)
  - [ticket/assignment/ui.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/modules/ticket/assignment/ui.md) (lines 120–500)
  - [ticket/reply/ui.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/modules/ticket/reply/ui.md) (lines 1–120)
  - [ticket/ui.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/modules/ticket/ui.md) (lines 90–313)
- Code and record sources verified: [styles.css](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/styles.css), [palette.arch.test.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/test/arch/palette.arch.test.ts), [ticket-create-page.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/ticket-create-page.tsx), [holiday-add-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/holiday/components/holiday-add-dialog.tsx), [holiday-rename-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/holiday/components/holiday-rename-dialog.tsx), [assignment-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx), [change-type-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/assignment/change-type-dialog.tsx), [ticket-fields.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/ticket-fields.tsx), [category-add-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/category/components/category-add-dialog.tsx), [category-edit-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/category/components/category-edit-dialog.tsx), [rename-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/department/components/rename-dialog.tsx), [sidebar.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/layout/sidebar.tsx), [sidebar-nav.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/layout/sidebar-nav.tsx), [topbar.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/layout/topbar.tsx), [form-label.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/form-label.tsx), [input.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/form/input.tsx), [use-discard-guard.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/ui/dialog/use-discard-guard.tsx), [reject-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/assignment/reject-dialog.tsx), [work-text-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/work/components/work-text-dialog.tsx), [close-no-response-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/work/components/close-no-response-dialog.tsx), [ticket-edit-dialog.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/ticket-edit-dialog.tsx), [status-pill.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/status-pill.tsx), [target-mark-pill.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/target-mark-pill.tsx), [queue-filters.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/queue/queue-filters.tsx), [reply-composer.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/reply/components/reply-composer.tsx), [target-default/components/index.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/target-default/components/index.tsx), [docs/lessons/README.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/README.md) (L236), and [code-fe-r2.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-code-fe-r2.md).

Limitations:
- Shell commands, `git diff`/`git log`, and repository test/gate scripts were disabled by tool rules; git commit SHAs cited in the plan ledger (such as `d555c078`, `c0cf3b8b`, `f51a4801`) and gate exit codes rely on the orchestrator report.
- Files outside slice W2 (skills and lesson files in slices W1 and W3) were not opened here and are covered by their own slices.

## Reviewer reply W3

Verdict: APPROVED
Summary: [Certain] All five new lessons (L232–L236), their `docs/lessons/README.md` rows, and the post-PLAN-r2 plan updates (BR1, BR2, D1, T7 Files, notes N4–N5, and the 7-column ledger) match the codebase, guard files, token values (`#5F8BA9`, `#558DB0`), and WCAG contrast ratios (`3.65:1`/`3.17:1` and `3.61:1`/`3.13:1`), with all lesson and note prose within STE-6/STE-7 word limits. Six low-severity documentation and ledger polish findings are open; no high or medium finding blocks approval.

Findings:
- id: F1
  severity: low
  rule: lessons-learned/references/template.md
  path: docs/lessons/L232-agy-review-timeout.md:1, docs/lessons/L233-rewrite-keeps-old-bullets.md:1, docs/lessons/L234-no-pipe-in-plan-cell.md:1, docs/lessons/L235-area-rule-lists-folder.md:1, docs/lessons/L236-contrast-every-surface.md:1
  evidence: `.agents/skills/lessons-learned/references/template.md:6,74` requires `# L0NN — <Title: the rule in five words or fewer>` and states `The title is the rule, not the incident: "Quote heredoc delimiters", not "Heredoc broke".` All five titles exceed five words (7–11 words), and L233–L236 describe the past-tense incident rather than the rule (e.g., `L234:1` reads `A pipe in a plan table cell broke the task graph`). Each `## Rule` body and `docs/lessons/README.md` row is compliant.
  fix: Shorten each H1 title to the rule in five words or fewer in command form (for example, `Use 30-minute AGY review timeout`, `Check old bullets after rewrite`, `Avoid pipes in plan cells`, `List area folder in Files`, `Check contrast on every surface`).
- id: F2
  severity: low
  rule: docs/ai-development-flow.md §7
  path: docs/plans/2026-12-24-fe-fiori-foundation.md:592,596-600,605
  evidence: `docs/ai-development-flow.md:506-507` defines the canonical `## Ledger` `Stage` values as `task`, `launch`, `security`, `self-review <code>`, `review-<STAGE>`, `qa`, `verify`, or `cleanup`. Lines 592 (`visual`), 596–600 (`fix`), and 605 (`hand-off`) use non-canonical stage labels.
  fix: Change `visual` (line 592) to `verify`, and change `fix` (lines 596–600) and `hand-off` (line 605) to `task`.
- id: F3
  severity: low
  rule: feature-execute/SKILL.md §3 step 8 (L213)
  path: docs/plans/2026-12-24-fe-fiori-foundation.md:580,582,594,604,605
  evidence: Five ledger rows keep unresolved `this commit` placeholders in `Commit in → out` (`T7 scope fix` at `:580`, `N4 scope rule` at `:582`, `N5 token amendment` at `:594`, `T15` at `:604`, `T16` at `:605`). `feature-execute/SKILL.md:116-117` (L213) directs copying actual commit IDs from git output in the next commit; `docs/lessons/L235-area-rule-lists-folder.md:24` already cites `7a51f321` for `T7 scope fix` while line 580 still reads `this commit`.
  fix: Replace each `this commit` placeholder with its real short commit SHA from `git log` on the next ledger commit.
- id: F4
  severity: low
  rule: -
  path: docs/plans/2026-12-24-fe-fiori-foundation.md:523,592
  evidence: Note N5 (`:523`) and the `visual` ledger row (`:592`) cite `queue-filters.tsx:84` for the `lg` filter row `bg-muted/50`. In `apps/web/src/features/ticket/components/queue/queue-filters.tsx`, `<div className="flex flex-wrap items-center gap-2 lg:rounded-md lg:border lg:bg-muted/50 lg:p-4">` is at line 82, while line 84 is `<InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>`.
  fix: Update `queue-filters.tsx:84` to `queue-filters.tsx:82` in Note N5 (`:523`) and the ledger row (`:592`).
- id: F5
  severity: low
  rule: -
  path: docs/plans/2026-12-24-fe-fiori-foundation.md:593
  evidence: The `review-CODE-fe` `r1` ledger row states `with V1–V3: 8 medium and 8 low accepted, 1 low rejected (S8 F1)`. Counting the dispositions in `docs/reviews/2026-12-24-fe-fiori-foundation-code-fe-r1.md:13-27` yields 8 medium accepted (`V1`, `S2 F1–F3`, `S4 F1–F2`, `S6 F1`, `S7 F1`), **7** low accepted (`V2`, `V3`, `S1 F1`, `S2 F4–F5`, `S3 F1`, `S6 F2`), and 1 low rejected (`S8 F1`).
  fix: Change `8 low accepted` to `7 low accepted` on line 593.
- id: F6
  severity: low
  rule: POLICY.md (public repo portability)
  path: docs/plans/2026-12-24-fe-fiori-foundation.md:547,576
  evidence: Line 547 (`## Execution Context`) and line 576 (`## Ledger`, `O3 smoke test`) commit the hardcoded local path `/Users/mandalika/.codex` (`CODEX_HOME=/Users/mandalika/.codex`). By contrast, `.agents/skills/orchestrator/references/transports.md:274` redacts this to `<Pro/Max home>` in this public repository (`POLICY.md:41`), and another machine cannot run the literal path as written.
  fix: Replace `/Users/mandalika/.codex` with `~/.codex` or `<Pro/Max home>` on lines 547 and 576.

Coverage:
- Diff: [review-f51a4801-W3.diff](file:///tmp/fe-fiori/branch-r1/review-f51a4801-W3.diff) (lines 1–775, complete).
- Slice W3 files (opened in full): [L232-agy-review-timeout.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/L232-agy-review-timeout.md), [L233-rewrite-keeps-old-bullets.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/L233-rewrite-keeps-old-bullets.md), [L234-no-pipe-in-plan-cell.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/L234-no-pipe-in-plan-cell.md), [L235-area-rule-lists-folder.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/L235-area-rule-lists-folder.md), [L236-contrast-every-surface.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/L236-contrast-every-surface.md), [docs/lessons/README.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/README.md#L1-L258), and [2026-12-24-fe-fiori-foundation.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fe-fiori-foundation.md#L1-L606) (specifically checked post-PLAN-r2 changes: BR1–BR2, D1, T7 Files, T15, N4–N5, Execution Context, and all 7-column Ledger rows).
- Standards and sources verified: [template.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/lessons-learned/references/template.md), [writing-standard.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md), [lessons.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/lessons-learned/scripts/lessons.ts), [ai-development-flow.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/ai-development-flow.md#L440-L560), [feature-execute/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/feature-execute/SKILL.md#L1-L150), [orchestrator/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/orchestrator/SKILL.md#L1-L300), [transports.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/orchestrator/references/transports.md#L1-L300), [review-loop.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/orchestrator/references/review-loop.md), [feature-plan/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/feature-plan/SKILL.md#L1-L150), [feature-plan/templates/plan.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/feature-plan/templates/plan.md), [visual-alignment.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/visual-alignment.md), [plan-graph.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/design-board/scripts/plan-graph.ts), [team.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/team.md#L1-L150), [POLICY.md](file:///Users/mandalika/Documents/Mandalika/ticketing/POLICY.md#L1-L150), [DESIGN.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md#L870-L984), [0028-responsive-fiori-merge.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/0028-responsive-fiori-merge.md), [styles.css](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/styles.css#L1-L150), [palette.arch.test.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/test/arch/palette.arch.test.ts), [queue-filters.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/features/ticket/components/queue/queue-filters.tsx), [menu-search-trigger.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/layout/menu-search-trigger.tsx), [user-avatar.tsx](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/web/src/components/layout/user-avatar.tsx), and review records [design-r1](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-design-r1.md), [design-r2](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-design-r2.md), [design-r3](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-design-r3.md), [plan-r1](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-plan-r1.md), [plan-r2](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-plan-r2.md), [fe-security](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-fe-security.md), [code-fe-r1](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-code-fe-r1.md), and [code-fe-r2](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fe-fiori-foundation-code-fe-r2.md).

Limitations:
- Shell commands were disallowed by tool rules, so git commit SHAs cited in the ledger and lessons (such as `7a51f321`, `5aa799ae`, `d555c078`, `c0cf3b8b`, and `git diff a39c5219..f51a4801 -- apps/ packages/`) and the `O7 baseline` gate outputs were not independently executed via git or Bun; they rely on the orchestrator's reported gate results at `f51a4801`.
- Scratch files outside the repo (`/tmp/fe-fiori/fe-1-out.txt`, `/tmp/fe-fiori/fe-4-out.txt`, `.design-board/fe-fiori-foundation-visual-2026-12-24/admin/report-assignment.md`) were not read.
- Requirement 2 (`DESIGN.md` full diff, `ADR 0028` full diff, and removed Known Deviation rows) belongs to slices W1–W2 and was checked only where needed as source evidence for W3's N5 token/ratio and T15 ledger claims.


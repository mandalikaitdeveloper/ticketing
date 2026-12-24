# CODE branch review r2: fiori-data-table

Reviewed commit: 88efdf0e · Previous: 2dcd124c · Base: 4c3717e7 · Stage: CODE (whole branch), delta check
Authors: code by Codex CLI (`gpt-6.2-sol`); records, lessons, and docs fixes by Claude Code (claude-opus-5-5)
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high` (effort high in the model id), `--mode plan --sandbox`, background; delta `2dcd124c..88efdf0e` without `docs/qa`, `docs/reviews`, and `docs/plans` (QA D4 code fix `b2b0d956`, branch r1 doc fixes `a21dc7ec`, lesson L243), and the seven r1 findings

Verdict: APPROVED. B1-F1–F3 and B2-F1–F4 fixed; 3 new low findings. The branch review loop ends (round 2 of cap 3).

## Dispositions

- R2-F1 (low, L243 `Source: QA` is not an allowed source): accepted. Fixed in the next commit (`Source: browser`).
- R2-F2 (low, L243 Guard cites the ledger `measure` rows, which hold no container widths): accepted. Fixed in the next commit: the Guard cites `## Discovery` Observed and Clarifications D4.
- R2-F3 (low, writing standard: the D4 threshold comments in `features/category/components/index.tsx:20-21` and `features/activity-log/components/index.tsx:17-18` are one sentence of 30 and 29 words): accepted, deferred to a follow-up. The fix is a punctuation change in FE-owned code. On this branch it needs a Codex fix dispatch, a security evidence update (L077), and another CODE round, for no behavior change. The next change to those two files splits the sentences.

No lesson: one-off slips. `lessons.ts check` does not check `Source`; that gap goes to the user as a follow-up.

## Reviewer reply

Verdict: APPROVED
Summary: All seven Round 1 findings (`B1-F1..F3`, `B2-F1..F4`) are fixed as recorded, and the D4 threshold change (`700`) keeps pop-in active at the `668 px` container (768/1024 px viewports) while preserving full mode at 1280 px (`924 px` container) and 1440 px (`1084 px` container) with real container-width tests [Certain]. Three low documentation and comment nits remain in `L243` and the two updated threshold comments, with no high or medium finding open.

Round 1 findings:
- B1-F1: fixed — `docs/DESIGN.md:981` splits the DS-L08 Known Deviations entry into six short sentences (max 21 words) and scopes the phone-card gap to the settings lists (`"Below 768px, the settings lists have no object-cell card."`).
- B1-F2: fixed — `docs/DESIGN.md:885` and `.agents/skills/frontend-design/references/visual-alignment.md:121` both restore `text-[11px]` and `"dialog subtitles, and other metadata"` in the small-text inventory.
- B1-F3: fixed — `docs/DESIGN.md:280` now states `(`DataTable` sets it; columns pass plain text, or a renderer with `meta.label`)`, matching `FU09` and `frontend-ui/references/data-table.md:160-165`.
- B2-F1: fixed — `docs/modules/ticket/work/ui.md:315` updates the relative plan link to `../../../plans/2026-12-24-fiori-data-table.md`.
- B2-F2: fixed — `docs/modules/ticket/ui.md:322` replaces `"today"` with `"before this change"` (`"(842/718 px at 1024 px before this change)"`).
- B2-F3: fixed — `docs/modules/ticket/ui.md:333` updates the pop-in wireframe from `Jenis: Gangguan` to `Jenis: Error Sistem`.
- B2-F4: fixed — `docs/lessons/L241-test-default-prop-path.md:20` and `docs/lessons/L242-focus-return-mark-only-on-return.md:20` split the test citation and explanation with a period (every sentence is at most 20 words).

Findings:
- id: R2-F1
  severity: low
  rule: lessons-learned
  path: docs/lessons/L243-check-width-acs-before-threshold.md:3
  evidence: Line 3 sets `Source: QA`, which is not in the allowed `SOURCES` list (`execution`, `review`, `verify`, `security`, `browser`, `user`) defined in `.agents/skills/lessons-learned/SKILL.md:45` and `.agents/skills/lessons-learned/scripts/lessons.ts:27` (`lessons.ts new` rejects `QA`; `lessons.ts check` misses it because it validates only `Area`).
  fix: Change `Source: QA` on line 3 to `Source: browser` (or `verify`) to match the QA black-box browser discovery.
- id: R2-F2
  severity: low
  rule: -
  path: docs/lessons/L243-check-width-acs-before-threshold.md:20
  evidence: The `## Guard` sentence claims `"Plan \`2026-12-24-fiori-data-table.md\` → Clarifications D4 and the ledger \`measure\` rows list the container width per viewport."` In `docs/plans/2026-12-24-fiori-data-table.md`, neither ledger `measure` row (`measure | N3` nor `measure | N3 after T15`) lists container widths per viewport; those values (`668/668`, `924/924`, `1084/1084`) live in `## Discovery` → `Observed` (with `668 px` and `924 px` summarized in `Clarifications` → `QA D4`). The two concrete 668 px tests and `Skill line: none yet.` are accurate.
  fix: Cite `## Discovery` → `Observed` instead of the ledger `measure` rows, e.g., `"Plan \`2026-12-24-fiori-data-table.md\` → \`## Discovery\` Observed and Clarifications D4 list the container width per viewport."`
- id: R2-F3
  severity: low
  rule: writing-standard#7
  path: apps/web/src/features/category/components/index.tsx:20-21
  evidence: Joining the two comment lines with a semicolon creates a 30-word descriptive sentence (`"// CDP on 2026-12-25 measured a 557 px full-mode minimum with 12 px text and long rows; 700 keeps Urutan in the pop-in line at a 668 px container (AC4, D4)."`), exceeding the 25-word descriptive sentence limit (`docs/conventions/writing-standard.md` rule 7, which applies to code comments). The same pattern appears in `apps/web/src/features/activity-log/components/index.tsx:17-18` (29 words).
  fix: Replace the semicolon with a period at the end of line 20 in `apps/web/src/features/category/components/index.tsx` and line 17 in `apps/web/src/features/activity-log/components/index.tsx` so each comment is two sentences (16 + 14 words, and 16 + 13 words).

Coverage: Checked `.agents/skills/frontend-code-review/SKILL.md`, `.agents/skills/frontend-dev-flow/references/rules.md`, `docs/conventions/writing-standard.md`, `.agents/skills/lessons-learned/{SKILL.md,references/template.md,scripts/lessons.ts}`, `docs/reviews/2026-12-24-fiori-data-table-code-branch-r1.md`, `/tmp/fiori-data-table/review/code-branch-r2-delta-f1cdd12b.diff`, `/tmp/fiori-data-table/review/plan-88efdf0e.md` (in full), every changed file in the delta (`apps/web/src/features/category/components/index.tsx`, `apps/web/src/features/activity-log/components/index.tsx`, `apps/web/src/test/category/category-page.test.tsx`, `apps/web/src/test/activity-log/activity-log-page.test.tsx`, `docs/DESIGN.md`, `.agents/skills/frontend-design/references/visual-alignment.md`, `docs/modules/ticket/ui.md`, `docs/modules/ticket/work/ui.md`, `docs/lessons/L241-test-default-prop-path.md`, `docs/lessons/L242-focus-return-mark-only-on-return.md`, `docs/lessons/L243-check-width-acs-before-threshold.md`, `docs/lessons/README.md`), and supporting code (`apps/web/src/components/ui/table/data.tsx`, `apps/web/src/test/components/table/table-container.fixture.ts`, `apps/web/src/features/category/components/table/columns.tsx`, `apps/web/src/features/activity-log/components/table/columns.tsx`, `docs/modules/category/ui.md`, `.agents/skills/frontend-ui/references/data-table.md`, `docs/lessons/L240-initial-focus-one-shot.md`).
Limitations: Per Rule Zero (no shell or terminal tools), did not run git commands to verify commit SHAs directly or execute `apps/web check`, `test:ui`, `verify-greps`, `check-parity`, `check:security`, or `lessons.ts check`; relied on the supplied delta diff, plan snapshot, orchestrator evidence at `94f2e51f`/`ff9731a1`, and direct file reads of the checked-out tree at `88efdf0e`. Unchanged code outside the delta and QA/review/ledger artifacts were not reviewed in this round.

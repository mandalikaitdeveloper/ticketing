# QA final review r1: fiori-data-table

Reviewed commit: 88efdf0e (code head b2b0d956) · Base: 4c3717e7 · Stage: QA final review round 1 (team mode, CODE prompt with the Team mode additions)
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high`, `--mode plan --sandbox`, background, under the QA holder Mikael Aditya N. CODE branch r2 ran in parallel on the same commit.

Verdict: APPROVED. 3 low, all accepted and fixed in the next commit (QA report only; no code change):

- F1: BB10 cites the settled screenshots `inspect/page-toclose-1280.png` and `bb/bb-activity-1440.png` instead of `inspect/page-ticket-1280.png` (captured during the column layout animation).
- F2: the stdout of `bb-activity.mjs`, `ac15.mjs`, and `table-small.js` is saved in `.design-board/fiori-data-table-qa/runs/`. The scripts ran again on 2026-12-25 against the same code (`fe` worktree at `8d4460f8`; `apps/` equal to `b2b0d956`) and scratch data. The values match the report: AC3 container 668 = scroll 668 with pop-in Aktivitas, Email; AC13 tooltip "Atur pin Waktu" and no `title`; AC14 checked → unchecked → checked; AC16 storage rewritten to `{"start":[],"end":[]}`; AC15 `/ticket?page=2&take=5` and TKT-7 at both widths; sub-12 px text in tables only the 9 px and 10 px status pills. BB3, BB7, BB8, BB13–BB16 cite those files.
- F3: WB3 cites `data-table-grid.tsx:126` (pop-in `td` `text-xs`). `Head commit:` names the code head `b2b0d956`, as in the earlier QA reports.

## Reviewer reply

Verdict: APPROVED
Summary: The QA report covers every acceptance criterion (AC1–AC16), every business rule (BR1–BR9) with verified `path:line` and exact test titles at `88efdf0e`, the required `self-review` ledger rows for SA/ARC/FE/QA (BE n/a), findings Q1–Q2, security evidence parity, and team-mode `Result:`/sign-off rules, with no high- or medium-severity findings in the QA report or the integrated diff [Certain]. Three low-severity evidence and traceability nits remain in the QA report and do not block approval.

Findings:
- id: F1
  severity: low
  rule: docs/qa/README.md (Black box testing)
  path: docs/qa/2026-12-24-fiori-data-table.md:30
  evidence: BB10 (AC10) cites `inspect/page-ticket-1280.png` to show `"Target, Diperbarui, Waktu right aligned with tabular-nums, header included"`. In `.design-board/fiori-data-table-qa/inspect/page-ticket-1280.png`, the header row was captured mid-Framer-Motion `<Reorder.Item>` layout animation (triggered when `DataTable` mounts at `containerWidth = 0` in pop-in mode and `ResizeObserver` switches it to full mode): the `TARGET` and `STATUS` header labels are missing/blanked out and `TIKET` is stretched horizontally (the same mid-transition capture appears in `inspect/page-activity-1280.png` and clips the `KATEGORI` pin icon in `inspect/page-category-1280.png`). The four cited UI tests (`ticket-list.test.tsx:116`, `worklist.test.tsx:282`, `activity-log-page.test.tsx:102`, `data-table-pop-in.test.tsx:50`) and the settled screenshots `inspect/page-toclose-1280.png` and `bb/bb-activity-1440.png` still prove AC10.
  fix: Cite settled screenshots that show the right-aligned date headers clearly (for example `inspect/page-toclose-1280.png` and `bb/bb-activity-1440.png`, or a settled `/ticket` capture) in BB10 alongside the UI tests.

- id: F2
  severity: low
  rule: docs/qa/README.md (Black box testing)
  path: docs/qa/2026-12-24-fiori-data-table.md:23,27-28,33-36
  evidence: BB8 cites `` `tools/table-small.js` output in the plan ledger `` and BB15 cites `` `tools/ac15.mjs` output (plan ledger) ``, but `/tmp/fiori-data-table/review/plan-88efdf0e.md` `## Ledger` (`T20 black box (first pass)`) records only the summary `"only status pills under 12 px in tables (Q7); AC15 PASS"` without the raw outputs (such as `"9 px Kategori, 10 px Log Aktivitas"` or `"/ticket?page=2&take=5 and TKT-7"`). Similarly, BB3, BB7, BB13, BB14, and BB16 cite `bb-activity.mjs` JSON keys (`ac3_1024`, `ac16_1440`, `ac13`, `ac14_*`), while `/tmp/fiori-data-table/tools/bb-activity.mjs:43` only logs to stdout and no saved log/JSON file is present in `.design-board/fiori-data-table-qa/` (though `bb/bb-activity-1024.png`, `bb/bb-activity-1440.png`, `bb/bb-activity-ac13.png`, `bb/bb-activity-ac14.png`, `widths-d4.txt`, `inspect/report-*.md`, and the UI tests corroborate the results).
  fix: Save the stdout of `bb-activity.mjs`, `table-small.js`, and `ac15.mjs` into `.design-board/fiori-data-table-qa/` (or record the key measured values in the plan ledger) so each cited evidence artifact matches its description verbatim.

- id: F3
  severity: low
  rule: docs/qa/README.md (White box testing)
  path: docs/qa/2026-12-24-fiori-data-table.md:5,61
  evidence: Two minor precision nits: (1) WB3 (line 61) cites `data-table-grid.tsx:131 (pop-in dd)` for 12 px pop-in text, whereas `text-xs` on the pop-in row is applied to the `<td>` at `apps/web/src/components/ui/table/data-table-grid.tsx:126` (line 131 is `<dd>`, which applies `tabular-nums` for `meta.date`); (2) line 5 lists ``Head commit: `90feac5a` (code at `ff9731a1`)``, where `90feac5a` does not appear in the plan ledger (the ledger jumps from `ff9731a1` on T20/T21 to `f1cdd12b` on T22 `self-review QA`).
  fix: Point WB3 at `data-table-grid.tsx:126` for the pop-in `text-xs` cell class, and ensure the `Head commit:` SHA (`90feac5a`, or `ff9731a1` / `f1cdd12b`) is also named in the plan ledger if the report is edited.

Coverage:
- QA report and rules: `docs/qa/2026-12-24-fiori-data-table.md`, `docs/qa/README.md`, `docs/qa/template.md`, `docs/qa/2026-12-24-fiori-ticket-assignment.md`, `docs/team.md`, `.agents/prompt-review.md`, `scripts/team-queue.ts` (`qaPassedWithSignOff`, `headCommitOf`, `deriveQaPassed`).
- Plan and review records: `/tmp/fiori-data-table/review/plan-88efdf0e.md` (`## Discovery` BR1–BR9, AC1–AC16, Clarifications Q1–Q12 & D1–D4, `## Design`, `## Tasks`, `## Ownership`, `## Execution Context`, `## Ledger`), `docs/reviews/2026-12-24-fiori-data-table-{design-r1,design-r2,plan-r1,plan-r2,code-track-r1,code-track-r2,code-branch-r1,fe-security}.md`, `docs/lessons/{README.md,L241-test-default-prop-path.md,L242-focus-return-mark-only-on-return.md,L243-check-width-acs-before-threshold.md}`, `docs/prd/README.md`.
- Integrated diff and source/test verification at `88efdf0e`: `/tmp/fiori-data-table/review/qa-final-88efdf0e.diff` in full (1724 lines); source files `apps/web/src/components/ui/table/{data.tsx,data-table-grid.tsx,column-pin-control.tsx,column-settings.tsx,data-table-pagination.tsx,sortable.tsx,column-pinning.ts,use-column-pinning.ts,table-features.ts}`, `apps/web/src/components/ui/use-tooltip-focus-return.ts`, `apps/web/src/features/{category,holiday,department,activity-log,ticket}/components/**`, `apps/web/src/features/ticket/work/components/worklist/worklist-rows.tsx`, `apps/api/prisma/schema.prisma` (`LoggingActivity.description @db.VarChar(255)` for Q2); test files `apps/web/src/test/components/table/{data-table-pop-in,data-table-grid,column-settings}.test.tsx`, `apps/web/src/test/{category/category-page,holiday/holiday-page,activity-log/activity-log-page,ticket/ticket-list,ticket/work/worklist}.test.tsx`.
- Evidence files in `.design-board/fiori-data-table-qa/`: `widths-baseline.txt`, `widths-final.txt`, `widths-d4.txt`, `minw-1600.txt`, `minw-1600-t15.txt`; all nine `inspect/report-*.md` files (`category`, `holiday`, `department`, `activity`, `ticket`, `worklist`, `toclose`, `assigned`, `unassigned`) plus `report-{category,holiday,department,activity,ticket}.json` and `{category,ticket,activity}.log`; screenshots `bb/bb-activity-{1024,1440,ac13,ac14}.png` and `inspect/page-{category-768,category-1280,ticket-768,ticket-1280,activity-1280,holiday-1280,department-1280,worklist-1280,toclose-1280,assigned-1280,unassigned-1280}.png`; scratch scripts `/tmp/fiori-data-table/tools/{run-pages.sh,bb-activity.mjs,ac15.mjs,table-small.js}` and `~/.agents/skills/sap-fiori/scripts/{inspect.mjs,lib/cdp.mjs}`.

Limitations:
- Per RULE ZERO (no shell or terminal tools), did not run `git` to verify commit SHAs (`90feac5a`, `ff9731a1`, `f1cdd12b`, `b2b0d956`, `88efdf0e`) or `git diff 4c3717e7..HEAD -- packages apps/api apps/web/src/app` directly against git history, did not list `.design-board/fiori-data-table-qa/` with a directory command (checked cited and expected filenames by direct path reads), and did not execute Vitest, `typecheck`, `check:security`, `check-parity`, or `team:queue`.
- CODE branch review round 2 on `2dcd124c..88efdf0e` runs in parallel with this round and was not read.

# QA final review r1 — it-dashboard-layout

Reviewed: report commit 2d3c2186 · Reviewer: codex:gpt-6-luna medium, exit 0

```text
Verdict: REVISE

Findings:  
F1 (medium) `/tmp/itdash/qa-r1/qa.md:1` — The report is labeled for head commit `4795d73a`, while this review targets report commit `2d3c2186`. The report also says its evidence uses code at `ecded199`, so it does not establish which report revision is under review. Fix: align the report’s commit metadata with `2d3c2186` or identify the reviewed report revision clearly.  
F2 (medium) `/tmp/itdash/qa-r1/qa.md:25` — BB11 marks zero data PASS based on a UI test, but the cited `dashboard-page.test.tsx` test checks KPI tile rendering; it does not assert seven zero rows, Total 0, or absence of `NaN`. `dashboard.charts.test.ts` does verify zero status rows and axis 0, but not Total 0. Fix: cite evidence that asserts every claimed outcome, or narrow the Actual and Result to the verified outcomes.

Coverage: `/tmp/itdash/qa-r1/qa.md`, `/tmp/itdash/qa-r1/dashboard-README.md` (matching BR/AC lines), `/tmp/itdash/qa-r1/dashboard.charts.test.ts`, `/tmp/itdash/qa-r1/fe-security.md`. `dashboard-page.test.tsx` was requested but its contents were truncated in the combined read, so I could not verify its cited test titles or assertions. Images were not opened.
```

## Dispositions (fix commit d2dc0b35)

- F1 accepted as wording: a report cannot name its own commit. The header now says that `4795d73a` is the branch head the report checks, and that the report commit follows it.
- F2 rejected with evidence: `apps/web/src/test/ticket/dashboard/dashboard-page.test.tsx:200-209` asserts "Total 0", 7 list items that end with ": 0", and no "NaN"; `:106-117` asserts the 0 value without `text-destructive`. The reviewer could not read the file (truncated read). BB11 now cites the line numbers.

# QA final review r1 — BE QA reports of slices S1 to S12 (PR #174)

Reviewed commit: `cd44e21` (branch `docs/qa-be-slices-s1-s12`, base `b533e56`) · Reviewer: Codex CLI `gpt-6-luna`, effort medium, read-only · Run by: Mikael (QA), 2026-12-18 · Stage: QA final review (`.agents/prompt-review.md` → Team mode)

The review ran in three parallel parts. Part A: S1, S2, S3. Part B: assignment, work-close, holiday-category, it-calendar. Part C: dashboard, dashboard-cards, notification, waiting-automation.

## Result

| Part | Verdict | Findings | Disposition |
|---|---|---|---|
| A | APPROVED | none | — |
| B | REVISE | B-F1 medium | accepted, fixed in this branch |
| C | REVISE | C-F1 medium | rejected with evidence |

## Dispositions

### B-F1 (medium): WB16 of the holiday-category report cites no test

Accepted. The report said "QA found no test title that names AC23". That note is wrong: `apps/api/src/test/holiday/holiday.route.test.ts:291` has the block "the activity log (AC23)" with the test "one CREATE with both dates and the name, one UPDATE, one DELETE; the no-op rename writes none". The test passed on `b533e56` (run 2026-12-18, 1 pass, 0 fail). The fix commit cites it in WB16. The result of the row stays PASS.

### C-F1 (medium): WB8 of the waiting-automation report and the AC38 test title disagree

Rejected. The title "AC38: target equal to now is late at no site" says that the ticket is not late at any site. The test expects `false` at every site (`apps/api/src/test/ticket/late-predicate.test.ts:56-57`). WB8 says "a target equal to `now` is not late". README AC38 says the same (`docs/modules/ticket/automation/README.md:211`). The reviewer read "late at no site" as "late". No change.

## Validation of the findings in the reports (orchestrator check on `b533e56`)

| Finding | Report status | Validation | Fix |
|---|---|---|---|
| S1-Q1 | open (narrowed) | valid: `department/api.md:62-64` omits `open_tickets`; `ResponsePersonSchema` returns it | PR #175 |
| S1-Q2 | open | valid: `person.service.test.ts:54` and `start-session.test.ts:84` say AC13; README AC10 and AC11 hold those cases | PR #175 |
| S1-Q3 | open (narrowed) | valid: `department/README.md` has 31 rows with `planned` after the module was finished | PR #175 |
| S2-Q1 | fixed in `6090d18` | valid: fixed on `b533e56` | — |
| S2-Q2 | open | valid: `searchFilter` joins the title and number matches with OR. SA decision 2026-12-18: keep the behavior and record it | PR #175 (docs and one test) |
| S2-Q3 | open | valid: `ticket/api.md:38,101` say 32 KiB; the create uses `limitUpload` (16 MiB, multipart) | PR #175 |
| S3-Q1 | fixed in `6090d18` | valid: fixed on `b533e56` | — |
| S3-Q2 | fixed in `6090d18` | valid: fixed on `b533e56` | — |
| S6-Q1 | open | valid: AC66 names only 200 + 409; the same idempotency key gives 200 + 200 (BR28) | PR #175 |

Other checks: every cited SHA is on `main`; every cited path exists; the CI counts on `b533e56` match (API 2,883 pass in 170 files, shared 724, migration 170). The three rows that the drivers mark FAIL (S1 BB29, S3 BB15, FC17) match the documented values. The black box driver runs are not in the repo, so this review did not repeat them.

Retest by QA after PR #175 merges: S1-Q1, S1-Q2, S1-Q3, S2-Q2, S2-Q3, S6-Q1. Then set each status to `fixed in <sha>`.

## Raw replies

### Part A

Verdict: APPROVED

Summary: [Likely] I found no high- or medium-severity issue in the three reports. The open findings in the reports are low severity and are described as unresolved; the PASS rows I spot-checked do not hide an Expected/Actual mismatch.

Findings: None.

Coverage:

- **S1 — `2026-12-17-ticket-roles-department-be.md`:** Checked its AC/BR mappings, UNVERIFIED BB33 and N/A rows, and WB evidence. Spot-checked eight WB rows against the cited code and test titles. Confirmed the cited security and CODE review records exist.
- **S2 — `2026-12-17-ticket-request-be.md`:** Checked its AC/BR mappings, UNVERIFIED and N/A rows, and the three listed open low findings. Spot-checked eight WB rows; the cited test titles exist. Confirmed the cited security and CODE review records exist.
- **S3 — `2026-12-18-ticket-reply-attachment-be.md`:** Checked its AC/BR mappings, UNVERIFIED BB26–BB28 and N/A rows, and both findings marked fixed. Spot-checked eight WB rows; the cited test titles exist. Confirmed the cited security and CODE review records exist.

Limitations: Read-only review only. I did not run the API or tests, reproduce black-box cases, or independently verify the historical runs and CI results cited in the reports.

### Part B

Verdict: REVISE

Findings:

- id: F1
  severity: medium
  rule: QA white box evidence
  path: [2026-12-18-ticket-holiday-category-be.md](docs/qa/2026-12-18-ticket-holiday-category-be.md:95)
  evidence: WB16 cites “BB16,” not a test file and test title. The QA rules require each white box row to name the test that proves it. BB16 is a black box activity-log check at lines 68–69; it does not provide the required white box test citation.
  fix: Add an existing test file and exact test title that verifies holiday activity-log rows, or mark WB16 FAIL and revise the report’s Result.

Coverage:

- **ticket-assignment:** Checked the AC/BR ledger and WB1–WB12 citations, including route, assignment, concurrency, target-default, and forced-history-failure evidence. The report maps AC52 to UNVERIFIED BB25 and WB9.
- **ticket-work-close:** Checked the AC/BR ledger and WB rows for worklist, access, state transitions, close timing, and history rollback. BB27 is marked UNVERIFIED and references WB16.
- **ticket-holiday-category:** Checked both module ledgers and the BB/WB mappings. The AC23 black box case exists as BB16; WB16 lacks its required test citation.
- **it-calendar:** Checked the AC/BR ledger, the fixed-clock and N/A rows, and the cited security and CODE review records. The cited review files and disposition exist.
- Checked the reported security and CODE review record paths across all four reports; the paths exist on HEAD.

Limitations:

- I did not run the API, tests, or gates, as requested. I spot-checked report evidence and record paths; this review does not reproduce the reported runs.

### Part C

Verdict: REVISE

**[Certain]** Laporan automation menyatakan hasil test dan ekspektasi AC38 dengan cara yang bertentangan. Tiga laporan lain tidak menunjukkan temuan yang mengubah cakupan atau hasil PASS berdasarkan pemeriksaan ini.

Findings:

- id: F1
  severity: medium
  rule: QA report PASS must match Expected and Actual
  path: [2026-12-18-ticket-waiting-automation-be.md](docs/qa/2026-12-18-ticket-waiting-automation-be.md:84)
  evidence: WB8 menyatakan test “AC38: target equal to now is late at no site” membuktikan target sama dengan `now` tidak terlambat, lalu memberi hasil PASS. Test memang mengharapkan semua lokasi menjawab `false`, tetapi judulnya menyatakan sebaliknya. README AC38 juga menyatakan target sama dengan `now` tidak terlambat ([README](docs/modules/ticket/automation/README.md:211); [test](apps/api/src/test/ticket/late-predicate.test.ts:56)). Klaim laporan tentang judul test tidak akurat.
  fix: Koreksi judul test atau rujukan/judul yang dicantumkan di WB8, lalu pastikan hasil PASS merujuk pada perilaku yang benar.

Coverage:

- `ticket-dashboard-be.md`: Saya cocokkan ledger AC/BR/AB dengan README, spot-check ketujuh WB backend yang berlaku terhadap lokasi kode dan judul test, serta memeriksa keberadaan security review dan CODE review. BB13 dan WB3 ditandai N/A untuk cakupan BE.
- `ticket-dashboard-cards-be.md`: Saya cocokkan ledger dengan README dan memeriksa kelima WB backend yang berlaku. WB6 dan BB8 ditandai N/A. Security review dan CODE review yang dirujuk tersedia.
- `ticket-notification-be.md`: Saya cocokkan ledger dengan README dan spot-check WB1–WB12 terhadap test yang dirujuk. BB22 dan WB13 ditandai N/A. Security review dan CODE review yang dirujuk tersedia.
- `ticket-waiting-automation-be.md`: Saya cocokkan ledger dengan README dan memeriksa WB1–WB8. WB8 memiliki temuan F1. Saya juga memeriksa status dua temuan low pada CODE review r3; laporan mencatat REVISE tersebut. Security review dan semua record CODE review yang dirujuk tersedia.

Limitations: Saya tidak menjalankan API atau test. Laporan kartu dashboard hanya memiliki lima WB backend yang berlaku, jadi jumlah delapan baris tidak tersedia untuk diperiksa. Review ini terikat pada HEAD `cd44e21`.

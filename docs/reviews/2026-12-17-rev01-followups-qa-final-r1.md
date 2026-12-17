# QA final review: rev01-followups and the frm-audit-gaps re-test, commit 188e8b0, round 1

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Started by the QA holder (Mikael) through the QA session. Stage: CODE (QA final review, team mode; `.agents/prompt-review.md` → Team mode).
Reviewed commit: `188e8b0` (QA reports on top of `main` `15f8245`). Reviewer choice: the user instruction of 2026-12-17 names Codex, `gpt-6-luna`, effort medium, cap 5.
Targets: `docs/qa/2026-12-17-rev01-followups.md`, the re-test section of `docs/qa/2026-12-17-frm-audit-gaps.md`, the diff of PR #133 and the later fixes (code only), the plan ledger, the review files of the branch.
Limitations of the run: read-only; the reviewer ran no test. The spec is not stored in the repo (scratch folder).

## Disposition (QA)

| ID | Severity | Disposition |
|---|---|---|
| F1 | medium | Confirms finding Q1 of report 1 (no test for the origin guard) and its severity. No change to the report. Q1 stays open and goes to BE. |
| F2 | low | Accepted. The suite asserts two writer sites (`assigned`, `started`), not one. Q2 now says 2 of 15 sites and 13 not asserted. |
| F3 | low | Rejected as stated. The orchestrator instruction asks to update the Result line and the Status of each finding. The BB and WB rows of Ragel are unchanged. The re-test section now says so in one sentence. |
| F4 | low | Accepted. QA ran a clean window of 40 callbacks again: requests 1 to 30 answered `invalid_request`, requests 31 to 40 redirected with `Retry-After: 60`. BB24 holds the new numbers. |
| F5 | low | Accepted. Q3 now says that no file under `docs/` names the value, and that QA did not check deploy notes outside the repository. |
| F6 | low | Accepted in part. A scan of the prose found three sentences over 25 words (environment and limits). They are split. The sentence the reviewer quoted is 15 words. |

Candidate lessons: none from this round.

## Reply of the reviewer (as received)

Verdict: REVISE

Summary: **[Certain]** Q1 tetap benar: belum ada test untuk `originGuard`, sementara AC7 meminta route test produksi. **[Certain]** Ditemukan juga ketidakcocokan pada hitungan Q2 dan status baris temuan di laporan kedua.

| ID | Severity | Path | Evidence (short) |
|---|---|---|---|
| F1 | medium | `apps/api/src/middleware/origin.ts:6` | No test covers `originGuard` or CORS. The AC7 tests in `env.defaults.test.ts` check the start without `NODE_ENV` and with `development` only. Q1 is right and medium is right. Fix: a route test with `NODE_ENV=production` for a missing, a foreign, and an allowed `Origin`. |
| F2 | low | `docs/qa/2026-12-17-rev01-followups.md:86` | The test at `clock-default.offset.test.ts:407` asserts `assigned` and `started`, so two writer types, in one test. Change the count of Q2 to two writers; keep the note that 13 others have no direct test. |
| F3 | low | `docs/qa/2026-12-17-frm-audit-gaps.md:149` | The diff changed the Status of Q1 to Q6 from `open` to `fixed`, while the re-test section says the first-run rows stay as they were. Restore the first status and write the fix status in the re-test section only. |
| F4 | low | `docs/qa/2026-12-17-rev01-followups.md:93` | BB24 expects 30 normal callbacks and records 19. The PASS is not supported by the expected text. Match the expected text to the remaining requests or run in a clean window. |
| F5 | low | `docs/qa/2026-12-17-rev01-followups.md:1` | The claim for Q3 is supported. The report did not check deploy procedures outside `docs/`, so limit the claim to the repository documents. |
| F6 | low | `docs/qa/2026-12-17-rev01-followups.md:1` | A sentence has more than 25 words if the parenthetical context counts. The report holds other long sentences; the audit gave no list of the five longest. Split long sentences and count the 25-word limit on the prose. |

Coverage: auth README (BR10, BR11, AC6, AC7); automation README (BR25, AC37); reply README (BR17, BR31, AC67, AC68); the plan and ledger T15; both QA reports, with the diff of report 2; the diffs of PR #133 and the later fixes; the search for origin and CORS tests; the offset clock test and the AC68 tests; the listed review files.

Limitations (of the reviewer): did not run tests or gates; did not check each WB `path:line` and test title one by one, so it cannot certify all of them; did not list the five longest sentences. No further code defect found for BR25, BR31, the index, LG-07, BR10, and BR13/BR17 in the diffs it read.

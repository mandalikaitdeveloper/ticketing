# QA final review r1 — FE takeover QA report

Reviewed commit: `0f21a84` (`docs/qa/2026-12-17-ticket-fe-takeover.md`; the code under test is `061e64a`).
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (`codex exec -s read-only`). The roster answer of the task named codex.
Author: Claude Sonnet 5.5, position QA. Round 1 of 3 (cap 3).
Slices (at most 150 rows each, L199): S1 = BB1–BB128; S2 = BB129–BB256; S3 = every other section (Result, Scope, Gaps, Backend-proven ACs, 68 WB rows, Security review, Findings, Not covered, Sign-off).
Which rows bind (L199): the Test, Browser case, and Result cells of BB and WB rows, and the Result, Gaps, Findings, and Security sections. The cut AC text in the "Expected" column, the notes, and the row order do not bind.

## Verdicts

| Slice | Verdict | Findings |
|---|---|---|
| S1 | REVISE | A1–A4 (medium) |
| S2 | REVISE | A1–A2 (medium) |
| S3 | REVISE | A1 (medium), A2 (high), A3 (medium), A4 (low) |

## Dispositions

| Finding | Claim | Disposition |
|---|---|---|
| S1-A1 BB89 | The cited test shows the "Diperbarui" column; it does not prove that T-9 shows above T-5 | **Accepted.** BB89 is a GAP (low). The test cell is empty; the Gaps table says why |
| S1-A2 BB102 | A thread test does not prove the 409 for four statuses | **Accepted.** The 409 is an API fact. BB102 is PARTIAL with the missing part named |
| S1-A3 BB113–BB115 | The worklist test is used for detail and Tiket Saya behavior | **Accepted.** BB113 now also cites `ticket/work/work-detail.test.tsx` › shows the mark, the first response, and 'Belum ada' when none. All three are PARTIAL with the missing part named |
| S1-A4 BB124 | The tests do not show a 409 with no reply for a cancelled ticket | **Accepted.** The 409 and "no reply exists" are API facts. BB124 is PARTIAL |
| S2-A1 BB163 | The test proves only that a 0 or null badge hides | **Accepted.** BB163 is PARTIAL: the fixture counts are API counts |
| S2-A2 BB220 | The cited test shows the generic text of the SSO error page, not a rate-limited login | **Accepted.** BB220 is a GAP (low) |
| S3-A1 WB14 | The GAP row cites a test that does not prove the sender label or the time | **Accepted.** The test cell is "—"; the Note names the nearest test |
| S3-A2 Result/Gaps | "21 GAP and all-low-risk contradict Q1 and Q2" (high) | **Rejected.** The report never says that every Gap is low-risk. The Result section says FAIL because Q1 and Q2 (medium) are open, which is the rule "PASS only if no high or medium is open and every Gap is low-risk". The Gaps table lists every GAP BB row with its risk (`docs/qa/2026-12-17-ticket-fe-takeover.md`, section Result, 4th bullet, and section Gaps). The reviewer's own text says the verdict is FAIL-consistent; it states no wrong count |
| S3-A3 Security | The security and CODE table is unverified | **Not a defect.** It is a limitation: the reviewer did not open the files. Repeated in round 2 with the files named |
| S3-A4 Findings | The fix SHAs are not checked | **Not a defect.** Same limitation. The QA author ran `git merge-base --is-ancestor` on `e05950a`, `68f8dc0`, `b4140f0`, `dbb9df0` and read the commit log for the other SHAs |

## Limitation of this round

All three reviewers reported that they did not open the cited test files, the run reports, or the evidence files. Their sample of at least 20 rows is not complete. Round 2 repeats the sample: the author extracts the test body of each sampled row into an evidence file so that the reviewer reads it, and names the files of the S3 checks.

## Fix commit

The report fixes are in the commit that follows `0f21a84` (`docs(qa): fix the rows that review r1 found unsupported`). After the fixes: 256 BB rows, 23 GAP, 82 PARTIAL, 68 WB rows, 4 WB GAP.

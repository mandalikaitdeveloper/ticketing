# QA final review r1 — single IT dashboard

Stage: QA final review. Reviewer: codex:gpt-6-luna (effort medium), read-only. Reviewed commit: 7481d4ce. Exit 0.

Verdict: REVISE

## F1 (high) — docs/qa/2026-12-21-single-it-dashboard.md:4 — head commit is deeccc23, not 7481d4ce

Disposition: **rejected**, with a wording fix. A report cannot name the commit that adds it. `deeccc23` is the last
code and records commit that QA tested. `git diff --stat deeccc23..7481d4ce` shows only the QA report and one plan
ledger row. The report line now says so.

# QA final review r2

Reviewed commit: 6de4950e. Exit 0. Verdict: REVISE. The reviewer accepts the F1 rejection of round 1.

## F1 (medium) — Result line format and BB test titles

Disposition: **accepted**. Fixes in the report:
- The Result line is now `Result: FAIL · Sign-off: pending`. PENDING is for solo mode only (`docs/qa/README.md` → Findings and result). The reason (open Q1) moved to Environment.
- Every BB row cites the full test title. BB10 also cites `layout/application-shell.test.tsx` for the Akses Ditolak shell.

# QA final review r3

Reviewed commit: 680bcac7. Exit 0. Verdict: REVISE. Round 2 F1 is fixed.

## F1 (medium) — BB1 did not prove that `/` shows no greeting

Disposition: **accepted**. FE adds the test "renders no greeting page at / for a system account (AC1)" in baa3197f.
RED: with the `index.tsx` of 3888d521 the test fails (5 failed, 6 passed in the file). GREEN: 11 passed. Web typecheck 0.
BB1 cites the test. The report head commit is now baa3197f.

# QA final review r4

Reviewed commit: 504a24f5. Exit 0. Verdict: REVISE. Round 3 F1 is fixed; the test-only delta has no finding.

## F1 (medium) — BB1 claimed the sidebar and menu search for a system account without a matching test

Disposition: **accepted**. FE adds "shows no greeting entry in the sidebar or the menu search for an is_system account (AC1)"
in 83f88417. RED: with `sidebar.config.ts`, `use.navigation.ts`, and `home-page.ts` of 3888d521 the test fails. GREEN: 14 passed.
Web typecheck 0. BB1 now names exactly what the two tests assert.

# QA final review r5 (last round of the cap)

Reviewed commit: 870d6886. Exit 0. Verdict: REVISE. Round 4 F1 is fixed; the test-only delta has no finding.

## F1 (medium) — the Result line must end with a name and a date

Disposition: **accepted** and fixed: `Result: FAIL · Sign-off: Mikael Aditya N, 2026-12-22`. The review cap (5) is
reached, so no round 6 ran. The fix changes only that line and the sign-off sentence.

# QA final review after the browser run

Round 6: reviewed 201c3bb4, REVISE: F1 (medium) BB12 variant "IT Admin without the dashboard key" had no browser evidence. Accepted as a wording fix: AC12 names only Pemohon and Staf IT; the variant is Vitest-only (3d4e6f1a).
Round 7: reviewed 3d4e6f1a, APPROVED. The user asked to finish QA and merge (2026-12-22), so rounds 6–7 run after the cap of 5.

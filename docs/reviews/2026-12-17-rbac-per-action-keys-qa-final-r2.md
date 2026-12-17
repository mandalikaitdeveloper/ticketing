# QA final review: rbac-per-action-keys, round 2

Date: 2026-12-17 · Reviewer: codex:gpt-6-luna (CLI Codex, effort medium, `codex exec -s read-only`; roster of the plan Execution Context) · Builder and QA author: claude:claude-sonnet-5-5
Commit reviewed: f51e0dc (code identical to 67e3659; the commit adds only the QA report) · Stage: CODE, QA final review (`.agents/prompt-review.md` → Team mode) · Earlier round: [r1](2026-12-17-rbac-per-action-keys-qa-final-r1.md), BLOCKED (spec defect)

Verdict: REVISE (the open medium finding is Q2 of the QA report, which the reviewer confirms)

Reviewer reply (translated from Indonesian, shortened; the reviewer wrote the original in Indonesian):

Summary: the reviewer agrees that Q2 is a medium finding and is still open. Q1, Q3, Q4, and Q5 are real and low. Q6 is a dependency audit finding outside this change. The reviewer adds no finding of its own.

| id | severity | rule | path | evidence | fix |
|---|---|---|---|---|---|
| F1 | medium | BR10, BR17; S05 | `apps/api/src/modules/auth/auth.service.ts:72` | The login calls `recordLogin` only when `identity.permissions.length > 0 \|\| identity.is_system`. A person who held `ticket:work` and logs in with no key keeps the old rows and stays assignable. QA reproduced it (BB93, BB94). | Update the snapshot of an existing person with an empty key list; keep "no row for a first login without a key"; add the relogin test. |
| F2 | low | - | `docs/modules/rbac/README.md` AC4 | AC4 says one list holds own and assigned tickets; `/tickets` is own rows only and `/tickets/worklist` holds the assigned rows (BB14). | Reword AC4 to name both lists. |
| F3 | low | - | `docs/modules/rbac/flow.md` → Allowed actions | The result table for the owner omits `remove`; BR25 and the grants allow it (BB41, BB44). | Add `remove` to the expected result in the flow and the AC. |
| F4 | low | T02 | `apps/api/src/test/ticket/ticket.assign.service.test.ts:140` | The test named in WB7 tests assignment and the key combination apart. No route test lets one person with `ticket:create` and `ticket:work` create a ticket and assign another (AC9, AB2). | Add one route test for the union. |
| F5 | low | - | `apps/web/src/test/layout/sidebar.permissions.test.ts:12` | The fixture `isSuperAdmin` and the title "super-admin via bypass" keep an old term; the permission code uses `effectiveKeys` and the wildcard gives no bypass. | Rename the fixture and the title. |
| F6 | low | - | `docs/qa/2026-12-17-rbac-per-action-keys.md` → Verification | `bun audit` exits with 2 moderate advisories in `minimatch` from dev tools. The change adds no dependency. | Handle it in a separate dependency job if the policy needs it. |

Coverage (reviewer): `AGENTS.md`, `docs/product-context.md`, the five RBAC module docs, ADR 0023, the plan and ledger, the QA report, review r1, and the BE and FE r2 reviews. Part of the production diff: migration, person snapshot, permission middleware, calendar, and some routes. Rules of the backend catalog. Part of the tests named by the white box table. Ledger rows `self-review SA`, `self-review ARC`, `self-review BE`, `self-review FE` exist with named commits; `self-review QA` is announced, not yet written. No password, token, cookie, or reset link in the report.

Limitations (reviewer): no `git`, test, gate, or write command ran. The reviewer did not finish all 3513 lines of the diff, and did not check ERP, live SSO, or the UI in a browser. The reviewer says these limits do not change the verdict, because the code and the QA evidence support Q2.

## Disposition

Each reviewer finding repeats a QA finding. None is new, and the reviewer found no defect in the QA report itself.

- F1 = Q2: accepted. Owner BE. The orchestrator dispatches the fix and asks QA for a re-test.
- F2 = Q1, F3 = Q3: accepted. Owner SA (AC4) and ARC (`flow.md`). Docs only.
- F4 = Q4: accepted. Owner BE. Low.
- F5 = Q5: accepted. Owner FE. Low.
- F6 = Q6: accepted as outside this branch. The orchestrator decides.

Limitation of this round: the reviewer read only part of the production diff. The next round (the delta of the Q2 fix, plus a full read of the auth and person-directory files) must cover the rest of the area at risk. The approval needs a round on the final commit after the fix (`.agents/prompt-review.md` rule 4).

Candidate lessons: (1) a review spec must name the read commands of each CLI (see r1). (2) A QA final review at effort `medium` does not finish a 3500-line diff in one reply; split the production diff into slices of at most 10 files (`review-lessons.md`) for the round on the final commit.

# Review: be-qa-gaps-2, CODE review, round 2

Date: 2026-12-18 · Branch: `bugfix/be-qa-gaps-2` · Reviewer: codex:gpt-6-luna, effort medium, read-only · Commit reviewed: `8b0f0e6` (delta `8e875c0..8b0f0e6`, 8 test files)
Binding rows (L199): automation AC17, AC37; work AC60, AC38; reply AC32, AC64; department AC20; rbac AC23. Earlier findings: `2026-12-18-be-qa-gaps-2-code-r1.md`.

Verdict: CHANGES REQUESTED (1 finding, accepted)

The reviewer confirmed the fix of S1-4 and found no open problem in the other eight fixes of round 1.

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| R2-1 | low | `route-keys.scope.route.test.ts` creates SSO sessions through `createSessionToken` and `afterAll` does not delete them | accepted; `afterAll` deletes the sessions of the prefix before `cleanupTickets` |

Candidate lessons: the same lesson as round 1 (a test that creates SSO sessions deletes them by prefix in its hook). Guard: none yet.

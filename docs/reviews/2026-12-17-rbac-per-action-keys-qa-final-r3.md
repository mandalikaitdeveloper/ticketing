# QA final review: rbac-per-action-keys, round 3 (slices)

Date: 2026-12-17 · Reviewer: codex:gpt-6-luna (CLI Codex, effort medium, `codex exec -s read-only`; roster of the plan Execution Context) · Builder and QA author: claude:claude-sonnet-5-5
Commit reviewed: 74522ae (code identical to `db1ef74`; the commits after `db1ef74` add only the QA report) · Stage: CODE, QA final review (`.agents/prompt-review.md` → Team mode) · Base: `35e68c2`
Method: the production diff of the branch (54 files; tests and docs excluded) in 6 slices of at most 10 files, one fresh Codex session per slice, run in parallel. Earlier rounds: [r1](2026-12-17-rbac-per-action-keys-qa-final-r1.md) BLOCKED (spec defect), [r2](2026-12-17-rbac-per-action-keys-qa-final-r2.md) REVISE (the fixed Q2).

| Slice | Files | Verdict | Finding |
|---|---|---|---|
| s1 | `packages/shared/src/**` (9 files), `schema.prisma` | APPROVED | none |
| s2 | migration SQL, `person-directory.ts`, `persons-holding.ts`, `validator.ts`, `permission.ts`, `auth.service.ts`, `me.service.ts`, `person.service.ts`, `session.shared.ts`, `reply-record.shared.ts` | APPROVED | none |
| s3 | 10 route files (category, department, person, holiday, it-calendar, dashboard, notification, reply, summary, target-default) | APPROVED | none |
| s4 | `ticket.controller.ts`, `ticket.route.ts`, `ticket.service.ts`, `ticket.utils.ts`, `work.route.ts`, `work.service.ts`, `reply.controller.ts` (1391 diff lines) | BLOCKED | The reviewer ran out of context after about 450 lines (no finding). Treated as unread. Split in round 4 |
| s5 | `it-calendar.controller.ts`, `it-calendar.service.ts`, `dashboard.service.ts`, `target-missed.service.ts`, `notification.service.ts`, `reply.service.ts`, `summary.service.ts`, `ticket-waiting.service.ts` | APPROVED | none |
| s6 | 9 files of `apps/web/src` (auth, shell gate, `home-page.ts`, permissions) | REVISE | F1 medium |

## s6 F1

- Evidence of the reviewer: `apps/web/src/features/auth/home-page.ts:26` — `homeFor` treats every key with the prefix `ticketing:` as enough for the dashboard. The registry also holds the foundation keys (`ticketing:integration:read`, `ticketing:activity-log:read`). A person who holds only `ticketing:integration:read` gets the dashboard, but the rule says Akses Ditolak for a session with no Ticketing key.
- Fix asked: limit the dashboard check to the keys that give access to the application pages, or define that set.

Disposition: REJECTED with evidence. The foundation keys are Ticketing keys of the registry (`packages/shared/src/rbac/permissions.ts`). `docs/modules/rbac/ui.md` line 14 sends "has a key" to the home page by keys; line 39 says "any other Ticketing key, or `is_system`" gives the Dashboard; only lines 13 and 40 ("no Ticketing key, not `is_system`") give Akses Ditolak. A person with only `integration:read` sees the Integrasi menu, so Akses Ditolak would hide a screen that the person may open. The server checks the key at every request (S01), so the home page is a hint only. The test `apps/web/src/test/auth/home-page.test.ts` ("sends a person with another Ticketing key to the dashboard", "ignores a key outside the Ticketing prefix") states the same rule. No code change. The slice goes again in round 4 with this disposition.

Coverage and limits (reviewers): each reviewer read its whole slice diff, the sections "Effective keys", "Data scope", "Allowed actions" of `flow.md`, the rules BR1 to BR18 and AB1 to AB9 (s1 to s3, s5 in full), and code and tests around the hunks as needed. No reviewer ran `git`, a test, or a gate. s1 to s3 and s5 note that parts of the system outside their slice were not judged.

Candidate lesson: a slice of 7 files can be too big for Codex at effort `medium` when the diff has 1400 lines and the reading list is long. Cap a slice by diff lines (about 500) as well as by file count.

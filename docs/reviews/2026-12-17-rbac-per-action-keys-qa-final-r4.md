# QA final review: rbac-per-action-keys, round 4 (re-sliced)

Date: 2026-12-17 · Reviewer: codex:gpt-6-luna (CLI Codex, effort medium, `codex exec -s read-only`) · Builder and QA author: claude:claude-sonnet-5-5
Commit reviewed: 74522ae (code identical to `db1ef74`) · Stage: CODE, QA final review · Base: `35e68c2` · Earlier round: [r3](2026-12-17-rbac-per-action-keys-qa-final-r3.md)
Method: the slice s4 of round 3 (BLOCKED) in four smaller slices, and the slice s6 again with the disposition of its F1. One fresh Codex session per slice. A first try of s4a, s4b (split in two) and s6 answered BLOCKED again (context ran out on a long reading list); the final specs keep the reading list to the slice diff, three sections of `flow.md`, and five business rules.

| Slice | Files (diff lines) | Verdict | Finding |
|---|---|---|---|
| s4a | `ticket.controller.ts`, `ticket.route.ts`, `reply.controller.ts` (334) | APPROVED | none |
| s4b | `ticket.service.ts` (407) | APPROVED | none |
| s4c | `ticket.utils.ts` (223) | APPROVED | none |
| s4d | `work.route.ts`, `work.service.ts` (427) | APPROVED | none |
| s6 | 9 web files (265), with the disposition of r3 F1 | APPROVED | none (the reviewer checked `ui.md` lines 10 to 45 and `home-page.test.ts` and kept no finding) |

Reviewer notes worth keeping: s4d confirmed that the key check in `actionScope` runs before any row read and that `lockForWork` uses a tagged SQL template; s4c confirmed that `grantsOf`, `transition`, and `allowedActions` use the same grant set; s4a confirmed that every route in the slice names its action key and that the controllers pass the session actor to the service.

Limits (reviewers): the four API slices did not open tests or code outside the slice, because their diffs gave no claim that needed it. No reviewer ran `git`, a test, or a gate.

## Result of the QA final review

Every slice of the production diff (s1, s2, s3, s5 in round 3; s4a to s4d and s6 in round 4) is APPROVED at commit `74522ae`, with no high or medium finding open. The QA report findings Q1 to Q6 stand as written in the report: Q1 to Q5 fixed and verified, Q6 tracked in `chore/minimatch-advisory`. Verdict of the QA final review: **APPROVED** (by slices; round 2 added no finding beyond Q1 to Q6).

Candidate lessons: (1) a Codex review spec needs an explicit short reading list; a mandatory read of `AGENTS.md`, the rule catalogs, and three module docs used the whole context of a medium-effort session. (2) Cap a slice by diff lines as well as by file count.

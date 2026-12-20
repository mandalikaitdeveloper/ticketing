# Plan: qa low followups

Date: 2026-12-21 · Branch: `bugfix/qa-low-followups` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: `ticket/assignment`, `ticket` (history)

## Brief

- Goal: fix the five low findings left open by the QA reports of target-start (Q2, Q3) and multi-assignee (Q3).
- Non-goals: no contract, migration, permission, or behavior change apart from the history text of Q2. `ticket-assignees.route.test.ts` stays untouched: PR #201 of another session owns it (user, 2026-12-21).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | component | `ticket-history.tsx`, `lib/utils/index.ts`, `ticket-detail.test.tsx` | `bug-fix`, `frontend-testing` | New case fails first (no element "10.00.00,100 → …"), then passes; `ticket-detail` 26 pass | – |
| T2 | fe | FE | test | `assignment-dialog.test.tsx` | `frontend-testing` | Two cases (failed, empty), each from an active proposal; mutation: no restore in the empty branch fails that case only | – |
| T3 | be | BE | test | `ticket.route.test.ts` | `backend-testing` | 200 at `.999Z`, 422 one millisecond later; mutation `<=` → `<` fails both 200 cases | – |
| T4 | be | BE | test | `ticket.read.service.test.ts` | `backend-testing` | Three history rows give two batched persons reads; mutation: one names read per row gives four and fails | – |
| T5 | be | BE | test | `migration/ticket-helpers.migration.test.ts` | `backend-testing`, `backend-database` | The PIC as the short-lived helper; `test:migration` passes; without the guard of `20261218160000`, `pic_id = NEW.person_id` raises at commit | – |
| T6 | qa | QA | docs | the two QA reports | none (QA checklist: docs/qa/README.md) | Q2, Q3 rows name their commits; `Result:` lines unchanged | T1–T5 |

## Record

Bug report (`bug-fix` §8):

- Symptom: QA lows. Target-start Q2: two planned starts inside one second showed the same text on both sides. Target-start Q3 and multi-assignee Q3: tests that passed with or without the code they name.
- Root cause: the history had two text tiers (minute, second) for a value stored to the millisecond. The tests used inputs that did not reach the branch or the bound they named.
- Fix: a third tier with milliseconds; each test now fails under a mutation of the code it names (Ledger).
- Security: no finding (`docs/reviews/2026-12-21-qa-low-followups-security.md`).

## Execution Context

- Plan approved: user, 2026-12-21 ("Setuju, jalankan")
- Execution mode: 1 · Transport: inline · Main executor: claude:claude-opus-5-5 (this session)
- Code reviewer: codex:gpt-6-luna, effort medium, read-only, one bundle per slice (user, 2026-12-21)
- Finish: push + PR to `dev`
- Team mode: team · Positions: SA=n/a; ARC=n/a; BE=Mikael; FE=Mikael; QA=Mikael

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| execute | T1 | claude:claude-opus-5-5 (FE) | `b220a5d` → `52c7a91` | `test:ui` `ticket-detail.test.tsx` | 1 → 0 | RED: element not found; GREEN: 26 pass |
| execute | T2 | claude:claude-opus-5-5 (FE) | → `1331214` | `test:ui -t "F5 r2"`; mutation | 0; 1 | 2 pass; mutation: 1 fail (empty case) |
| execute | T3 | claude:claude-opus-5-5 (BE) | → `fec329d` | `bun test ticket.route.test.ts -t "F1, F2"`; mutation | 0; 1 | 13 pass; mutation: 2 fail |
| execute | T4 | claude:claude-opus-5-5 (BE) | → `3c613f3` | `bun test ticket.read.service.test.ts`; mutation | 0; 1 | 103 pass; mutation: 4 reads, 1 fail |
| execute | T5 | claude:claude-opus-5-5 (BE) | → `b0a9f3f` | `test:migration -t "live row"` | 0 | 1 pass |
| execute | T6 | claude:claude-opus-5-5 (QA) | → `d7a3453` | – | – | QA rows updated |

| verify | all | claude:claude-opus-5-5 | `b0a9f3f` | API gate; API test; `test:migration`; web gate; `test:ui`; parity | 1; 0; 0; 0; 0; 0 | API gate: typecheck error in T4 (fixed in `a141c52`); API 3128 pass; migration 206 pass; web logic 838, UI 767 pass; parity 0 error |
| review r1 | all | codex:gpt-6-luna medium | `d7a3453` | 2 slices, bundles | 0 | fe APPROVED; be REVISE F1 (regex shape) → `a141c52`, mutation 6 reads fails; API gate 0 after the fix |
| review r2 | all | codex:gpt-6-luna medium | `10dc21a` | delta | 0 | APPROVED |

Lessons: none — the typecheck error of T4 was a one-step slip that the gate caught before the push. The duplicate PR #201 is the user's other session; the user chose to leave it there.

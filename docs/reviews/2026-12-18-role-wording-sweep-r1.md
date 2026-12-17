# Review: role-wording-sweep, rounds 1 and 2

Reviewer: codex `gpt-6-luna`, effort medium, read-only. Binding rows: rbac README BR1 to BR14 and ADR 0023.
Round 1 ran six slices in parallel on commit `a53ddc0` (42 files). Round 2 ran one slice on the six fixed files.

## Round 1

| Slice | Files | Verdict | Findings |
|---|---|---|---|
| 1 | auth, category, holiday, notification api and data | BLOCKED | `holiday/README.md` AB1 joined `read` and `manage` for every endpoint. Fixed: one case per endpoint |
| 2 | department | BLOCKED | AC1 to AC3 used short keys. Fixed: full registry keys |
| 3 | it-calendar, notification README, rbac README | PASS | none |
| 4 | ticket core, assignment, dashboard | BLOCKED | `ticket/ui.md` let `read-own` gate the create page. Fixed: `ticketing:ticket:create` gates it |
| 5 | work, reply | PASS | minor: `work/ui.md` back link wording; `reply/README.md` point 16 history wording. Both fixed |
| 6 | summary, automation | PASS | minor: Bell panel scope. Fixed: "own rows only" |

## Round 2

| Slice | Verdict | Findings |
|---|---|---|
| 7 (six fixed files) | BLOCKED | major: `reply/README.md` AC10 dropped the `role` field from the rejected fields. Fixed: `role` is back in the list. minor: department Q5 wording. Fixed: marked as history |

## Rounds 3 and 4

| Round | Slice | Verdict | Findings |
|---|---|---|---|
| 3 | `reply/README.md`, `department/README.md` | BLOCKED | major: answered Clarifications Q2 and Q10 of department still named the S1 role as active. Fixed: an appended history mark that points to BR14 and BR19. The answers keep their substance |
| 4 | `department/README.md` | PASS | major (reported with PASS): Q14 named the IT Admin role without a history mark. Fixed the same way |

Result: no open finding after round 4. Rounds used: 4 of 5.

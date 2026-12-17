# Review r1 to r3: audit-148-rules-lessons (docs job, skills and rules)

Branch: `docs/audit-148-rules-lessons`. Job type docs: a reviewer of another model family is required (flow §2.0).
Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only, new session per slice. Author: claude:claude-sonnet-5-5.
Binding rows: issue #148 text (items A12 to A18, lessons), the module docs `category/api.md`, `holiday/api.md`, `auth/api.md`,
the `Rule` column of each lesson row in `docs/lessons/README.md`, and `lessons-learned` → Fold step 4. Provisional: none.

## Round 1 (commits 048e455 and b130256, 38f8d38)

| Slice | Files | Verdict | Findings |
|---|---|---|---|
| 1: named exceptions | `rules.md`, `rules/api.md`, `rules/architecture.md`, decisions table | REVISE | F1 medium, F2 low |
| 2a: fold, skills part 1 | `backend-verify`, `backend-database`, `backend-endpoint`, `frontend-route`, `frontend-forms`, README rows | APPROVED | none |
| 2b: fold, skills part 2 | `orchestrator` (3 files), `feature-plan`, flow, `testing-policy`, `review-lessons`, `frontend-security-review`, README rows | APPROVED | none |
| 3: records and plan | A16 correction, r7, decisions, plan, README note | REVISE | F1 low, F2 medium |

| Finding | Disposition |
|---|---|
| 1.F1 (medium): the R005 note showed `^(RequestCreate\|RequestUpdate)` with a backslash, unlike the checker regex | Accepted, fixed in abe16a8. The table row now describes the check in words; the regex stays in `rules/api.md`. |
| 1.F2 (low): `rules/api.md` EX-H01 omitted the holiday `z.input` Query DTO | Accepted, fixed in abe16a8. |
| 3.F1 (low): the README note cited a `git log -S` command that matches its own text | Accepted, fixed in abe16a8. The note says the check used `git log -S` once per id and gives no self-matching command. |
| 3.F2 (medium): the plan mini had four tasks (max three) | Accepted, fixed in abe16a8. The review is a gate, so the fourth row is gone. |

## Round 2 (commit abe16a8, slices 1 and 3 only; slices 2a and 2b had no change)

| Slice | Verdict | Findings |
|---|---|---|
| 1 | APPROVED | none |
| 3 | REVISE | F1 low: the plan ledger had no row for T1 |

F1 (low): accepted. The ledger gets a T1 row. Slice 3 goes to round 3.

## Round 3 (slice 3 only)

Slice 3: APPROVED, no findings. The T1 ledger row exists and this record matches rounds 1 and 2.

Final verdict: APPROVED (slices 1, 2a, 2b, 3). No open finding. QA report: n/a — docs only.

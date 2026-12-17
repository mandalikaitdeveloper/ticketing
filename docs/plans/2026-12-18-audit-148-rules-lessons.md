# Plan: audit-148-rules-lessons

Date: 2026-12-18 · Branch: `docs/audit-148-rules-lessons` (flow §2.0) · Tier: Fast (plan mini) · Job: docs
Modules: none (rule catalog, review records, lessons)

## Brief

- Goal: close the decision, process, and lessons items of audit #148 (A12 to A18 parts, and the lessons fold). Refs #148.
- Orchestrator decision under the user's AFK instruction (2026-12-18), reversible, by the rule (1) module docs, (2) no breaking change, (3) smallest change: keep the code for A12, A13, A14, and A15, and record each as a named exception (EX-H01, EX-H05, EX-A06, EX-E01) in `rules.md` with the detail rule files.
- Orchestrator decision under the user's AFK instruction (2026-12-18), reversible: the R005 regex note is docs only. No checker change, because the shipped schemas that EX-H01 accepts would fail a tighter regex.
- Orchestrator decision under the user's AFK instruction (2026-12-18), reversible: D04 and D13 stay accepted; no edit of an applied migration (D01).
- Orchestrator decision under the user's AFK instruction (2026-12-18), reversible: the fold shows its table in `docs/reviews/2026-12-18-audit-148-decisions.md` and does not stop for approval.
- Approval: on 2026-12-18 the user said "selesaikan semuanya hingga merge" and "jangan ada konfirmasi karena saya afk". This is the Plan stop approval, execution mode 1 (Full execution).
- Non-goals: no product code, no checker code, no migration, no QA report (`QA report: n/a — docs only`).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | rules | `.agents/skills/backend-dev-flow/references/rules.md`, `rules/api.md`, `rules/architecture.md` | `module-documentation` | `lessons.ts check`, `bun run check:workflow`; reviewer reads the four exception rows | – |
| T2 | docs | QA | records | `docs/reviews/2026-12-17-frm-audit-gaps-be-security.md`, `docs/reviews/2026-12-18-it-calendar-be-code-r7.md`, `docs/reviews/2026-12-18-audit-148-decisions.md` | `module-documentation` | r7 slices A and B APPROVED; six API rows in the A16 record | – |
| T3 | docs | ARC | lessons | `docs/lessons/README.md`, 21 entry files removed | `lessons-learned` | `lessons.ts check`: 0 errors, 6 active, no fold warning | – |

The cross-model review of the rule, skill, and record files is a gate, not a task (`docs/ai-development-flow.md` §5).

## Execution Context

- Plan approved: user, 2026-12-18, AFK instruction in the orchestrator session (see Brief). This is the Plan stop approval.
- Execution mode: 1 (Full execution)
- Transport: inline
- Main executor: claude:claude-sonnet-5-5 (ARC and QA holder Mikael)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), another model family (flow §2.0)
- Review cap: 5
- Finish: push + ready PR + CI check; the user merges
- Team mode: team (`origin/main`)
- Positions: SA, ARC, BE, FE, QA = Mikael (`bun run team:whoami`)

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| review-CODE r7 | T2 | codex:gpt-6-luna medium | 0b1dc0e | `codex exec -s read-only` (two slices) | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-18-it-calendar-be-code-r7.md` |
| docs | T1 | claude:sonnet | 0b1dc0e → 048e455 | `bun run check:workflow` | 0 | `workflow-check: 0 error`; four named exceptions and the R005 note written |
| review-CODE r1 to r3 | T1, T2, T3 | codex:gpt-6-luna medium | 38f8d38 → HEAD | `codex exec -s read-only` (4 slices, then slices 1 and 3, then slice 3) | 0 | r1: 2 APPROVED, 2 REVISE (4 findings, all accepted); r2: slice 1 APPROVED, slice 3 REVISE (1 low, accepted); r3: APPROVED; `docs/reviews/2026-12-18-audit-148-rules-lessons-r1.md` |
| lessons check | T3 | claude:sonnet | 0b1dc0e + working tree | `bun .agents/skills/lessons-learned/scripts/lessons.ts check` | 0 | 199 lessons: 6 active, 193 folded; 6 warnings for the unused ids L051, L058, L114, L124, L171, L172 (recorded in the index) |

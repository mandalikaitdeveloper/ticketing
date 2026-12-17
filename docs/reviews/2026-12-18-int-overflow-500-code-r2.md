# Review: int-overflow-500, QA final review, round 2

Date: 2026-12-18 · Branch: `bugfix/int-overflow-500` · Reviewer: codex:gpt-6-luna, effort medium, read-only · Commit reviewed: `157e92b` (QA report)
Binding rows (L199): ticket README BR12 and AC22; notification README BR18 and AC37; notification `api.md` line 55; it-calendar README AC28 and `api.md` Query rules.

Verdict: CHANGES REQUESTED (1)

- **F1 (medium, accepted):** BB12 cited ticket BR18 (the time zone rule). The route-key test belongs to rbac BR18 and AC23. Fix: the row now cites rbac AC23.

Reviewer notes: the it-calendar docs match the assignee-only filter and the current IT Staff list. The report leaves the sign-off pending for the user. Every other BB and WB row has coverage.

# Review: vite-advisory, CODE, round 1

Date: 2026-12-17 · Branch: `chore/vite-advisory` · Reviewer: codex:gpt-6-luna, effort medium, read-only · Commit reviewed: 79a04e1

Verdict: CHANGES REQUESTED (2 findings, both on the plan mini; the dependency change is sound).

| # | Severity | Finding | Decision |
|---|---|---|---|
| 1 | Medium | The plan attributes the `minimatch` advisories to `@ticketing/api` only; `archunit` and `ts-morph` are also in `apps/web/package.json`. | Accepted in part. Both workspaces declare them; `bun audit` prints only the `@ticketing/api` path. The plan now names both. |
| 2 | Low | The Record repeats the `apps/api` attribution. | Accepted. Fixed with finding 1. |

Reviewer notes: `^8.3.7` keeps the caret style and excludes the vulnerable range. The lock resolves `vite@8.4.4`, no major crossing. Lock changes match the Vite dependency update (`rolldown` 1.5.1, `postcss` 8.5.35, optional packages).

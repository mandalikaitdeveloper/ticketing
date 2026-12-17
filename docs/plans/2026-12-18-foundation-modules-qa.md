# Plan mini — QA of the foundation modules (T6)

Branch: `docs/qa-foundation-modules`. Tier: docs (QA position, plus ARC for the PRD rows). Base: `main` 8f36c97.
Modules: `activity-log`, `integration-client`, `dashboard` (rows of `docs/prd/README.md`).

## Approval

On 2026-12-18 the user said "selesaikan semuanya hingga merge" and "jangan ada konfirmasi karena saya
afk". That is the Plan stop approval. Mode 1 (Full execution).

## Orchestrator decisions under the user's AFK instruction (2026-12-18), reversible

1. The three modules have no module docs and no AC rows. The black box cases come from the route files,
   the shared schemas, the web screens, and, for the dashboard, `docs/modules/rbac/README.md` BR12, AC16,
   AC24 and `docs/modules/navigation.md` → Home page (rule 1: the behavior the docs already state, else
   the code). The report names `n/a` in the AC column when no AC exists.
2. A black box row without a test is a GAP. A medium GAP gets a test in this branch (test-only). Product
   code stays unchanged (rule 3: smallest change).
3. The new tests describe behavior that already exists. They pass on the first run, so no RED on an
   assertion is possible (L194). The report says so.
4. The PRD rows stay `qa` and name the report. The orchestrator signs, then the row moves to `implemented`.
5. QA report: `QA report: required` (new tests, black box and white box rows).

## Tasks

| # | Task | Skill | Verification |
|---|---|---|---|
| 1 | Run the existing tests of the three modules | backend-testing, frontend-testing | `bun run --cwd apps/api test <files>`, `test:logic`, `test:ui`; results in the report |
| 2 | Add tests for the GAP rows (test-only) | backend-testing, frontend-testing | the new files pass; `apps/web` gate |
| 3 | Write `docs/qa/2026-12-18-foundation-modules.md` | module-documentation | codex QA final review APPROVED |
| 4 | Update the three PRD rows | module-documentation | `bun scripts/check-parity.ts --strict` |

## Ledger

| Task | Result | Commit |
|---|---|---|
| 1 | done: API 91 pass, web logic 83 + 16 pass, web UI 32 pass | – |
| 2 | done: API 6 pass, web UI 10 pass | see the branch log |
| 3 | see the branch log | |
| 4 | see the branch log | |

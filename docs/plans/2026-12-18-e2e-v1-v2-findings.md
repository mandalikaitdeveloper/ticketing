# Plan mini (Bug): findings E1–E3 of the E2E V1–V2 QA report

Job type: `bugfix` · Tier: Bug (E2 and E3 are small frontend fixes; E1 is a doc drift) · Branch: `bugfix/e2e-v1-v2-findings` (from `dev`, PR into `dev`)
Reviewer: Codex CLI `gpt-6-luna`, effort medium. Source report: `docs/qa/2026-12-18-e2e-v1-v2.md` (PR #177, Ragel Listiyono).
Positions: SA=Mikael (E1 doc); FE=Mikael (E2, E3); QA=Mikael (re-run in the report).

## Findings and decisions (user, 2026-12-18: "fix them and merge to dev")

| ID | Validation | Decision |
|---|---|---|
| E1 | Valid doc drift. `docs/modules/rbac/ui.md:160` (Rev.01, the newest cross-module rule): a guarded route without the key redirects to `/`; the API 403 is the authority. The code follows it (`apps/web/src/features/auth/require-permission.ts`). Older dashboard AC2, summary AC18, and dashboard `ui.md:106` still say "Akses Ditolak". | Align the three dashboard docs with the rbac rule. No code change. |
| E2 | Valid. The staff options show `person.name` only (`assignment-dialog.tsx:47`); two staff with one name look the same. The person item has `email`. | When two or more staff share a name, the option label adds the email. A unique name keeps today's label. Apply to every staff picker. |
| E3 | Valid. The date picker passes the date-fns `id` locale; react-day-picker keeps English accessible labels. `react-day-picker/locale` ships `id` with Indonesian labels. | Use the react-day-picker `id` locale in the calendar. |

## Tasks

| # | Owner | Change | Verification |
|---|---|---|---|
| T1 | SA | E1: dashboard README AC2, summary README AC18, dashboard `ui.md:106` | Review |
| T2 | FE | E2: one shared label helper, used by every staff picker; logic test first | `bun run --cwd apps/web test:logic` (new test RED then GREEN) |
| T3 | FE | E3: react-day-picker `id` locale; UI test of an Indonesian nav label | `bun run --cwd apps/web test:ui` |

## Ledger

| Date | Who | Step | Result |
|---|---|---|---|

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
| 2026-12-18 | Claude Sonnet (worker) | T1 `06a0627`: dashboard AC2, summary AC18, dashboard `ui.md` States, and the same "Akses Ditolak" drift in dashboard `ui.md` lines 13 and 83 and summary `ui.md` lines 117 and 141 | docs only; API 403 clauses kept; dashboard AC24 names no screen, unchanged |
| 2026-12-18 | Claude Sonnet (worker) | T2 `2f6cb1e`, `2873e61`: `lib/person-label.ts` (`personLabels`), used by the assignment dialog and the queue "Semua staf IT" filter | RED: `person-label.test.ts` failed on the missing module; GREEN: 4 logic tests + dialog test with duplicate names. The IT calendar staff filter is not changed: its endpoint returns `id` and `name` only (open question) |
| 2026-12-18 | Claude Sonnet (worker) | T3: `Calendar` defaults `locale` to `react-day-picker/locale` `id`; the two `locale={id}` props of `date-picker.tsx` removed (date-fns `id` stays for text format) | RED: `calendar.test.tsx` failed ("Go to the Previous Month"); GREEN: 2 UI tests, `src/test/components/ui` 51 passed |
| 2026-12-18 | Claude Sonnet (worker) | Code review r1 F2: the deny wording of dashboard README AC2, summary README AC18, dashboard and summary `ui.md` now says: the route guard redirects to `/`, and `/` opens the home page of the keys (for example the IT Staff queue); the permission matrix header says the same | docs only |
| 2026-12-18 | Claude Sonnet (worker) | Code review r1 F1: the evidence file is `docs/reviews/2026-12-18-e2e-v1-v2-findings-fe-security.md` in the template of `frontend-security-review` | `check:security`: `security-quality: PASS (15 changed files, 1 security scope(s))` before and after the `Re-review:` update |

# QA: single IT dashboard

Date: 2026-12-22 · Branch: `bugfix/single-it-dashboard` · Plan: [2026-12-21-single-it-dashboard](../plans/2026-12-21-single-it-dashboard.md)
Modules: [dashboard](../modules/dashboard/README.md)
Head commit: `83f88417` (the last code commit QA tested; later commits change only this report, review records, and ledger rows) · Team mode: team · QA holder: Mikael Aditya N
Result: PASS · Sign-off: Mikael Aditya N, 2026-12-22

## Environment

- Vitest 5 logic and UI suites in `apps/web` (jsdom); no API or database: the change is frontend only.
- Accounts per role: the preset fixtures `PRESET_ADMIN_IT`, `PRESET_IT_STAFF`, `PRESET_REQUESTER` and key lists in the tests; no real account.
- Browser verification (2026-12-22, user request "QA jalankan"): Chromium (Playwright) on the branch code, API on :4100 and web on :4101 against a scratch database `ticketing_qa_dash` (dropped afterwards) and scratch Redis 6390 db 5. No live ERP: each preset session was minted with `startSession` (the function the SSO callback calls), and the browser got only the httpOnly refresh cookie, so the real `/api/auth/refresh` and `/api/app/me` bootstrap ran. Screenshots in `/tmp/single-it-dashboard/qa/` (not committed).
- Browser results: BB2 Admin IT → `/ticket/dashboard`, sidebar starts "Dasbor IT, Penugasan Tiket"; BB4 `is_system` → `/ticket/dashboard`; BB5 read-all only → `/ticket/assignment?view=unassigned&page=1&take=20`; BB10 no key → stays on `/` with "Akses Ditolak" and no sidebar; BB12 Staf IT and Pemohon open `/ticket/dashboard` → `/ticket/worklist?tab=active…` and `/ticket?page=1…`, no loop, no page error. AC12 names only the Pemohon and Staf IT presets, so these two browser cases cover it; the extra BB12 variant "IT Admin without the dashboard key" is proven by Vitest only (`dashboard.route.test.ts`). No page shows "Selamat datang"

## Black box

Cases from AC1–AC13 of the module README. "Vitest" means the case ran as a route or hook test that drives the real router, guard, or hook.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | main | System account (`is_system`, no key); open `/`, the sidebar, and Cari menu | No greeting page at `/`; no greeting entry and no link to `/` in the sidebar or the menu search; one Dasbor IT | No greeting text or heading at `/`; no `/` link and no "Dashboard" title in the sidebar; no `/` result and one Dasbor IT in the menu search | PASS | `layout/use.navigation.test.tsx` → "shows no greeting entry in the sidebar or the menu search for an is_system account (AC1)" (added in 83f88417; fails on the code of 3888d521); `dashboard/home-redirect.test.ts` → "renders no greeting page at / for a system account (AC1)" |
| BB2 | AC2 | main | Admin IT preset opens `/` | Dasbor IT opens; Penugasan Tiket stays in the menu | Navigate to `/ticket/dashboard` | PASS (Vitest and browser) | `home-redirect.test.ts` → "sends the Admin IT preset to Dasbor IT, before Penugasan tiket (AC2)" |
| BB3 | AC3 | main | Only `dashboard:read`; open `/` and Cari menu | Dasbor IT is the first link and opens; search lists it once | First entry, one search result | PASS | `sidebar.permissions.test.ts` → "shows Dasbor IT for dashboard:read only, first and before Penugasan Tiket (dashboard BR2, AC2, AC3)"; `home-page.test.ts` → "sends a person with only dashboard:read to Dasbor IT (BR2, AC3)" |
| BB4 | AC4 | boundary | `is_system` with no key opens `/` | Dasbor IT opens; one dashboard entry | Navigate to `/ticket/dashboard` | PASS | `home-redirect.test.ts` → "sends an is_system account without a key to Dasbor IT (AC4)"; `home-page.test.ts` → "never sends an is_system account to a ticket page, whatever ticket keys it holds (BR2, BR6, AC12)" |
| BB5 | AC5 | main | Only `ticket:read-all` opens `/` | Penugasan Tiket with its default search | Navigate with the default search | PASS (Vitest and browser) | `home-redirect.test.ts` → "sends ticket:read-all without the dashboard key to Penugasan tiket with its defaults (AC5)" |
| BB6 | AC6 | main | Staf IT, with and without the Pemohon preset | Antrean Saya with its default search | Navigate to `/ticket/worklist` | PASS | `home-redirect.test.ts` → "sends %s to Antrean saya with its default search (AC6)" (2 cases) |
| BB7 | AC7 | main | Pemohon preset opens `/` | Tiket Saya; Kalender IT stays | Navigate to `/ticket` | PASS | `home-redirect.test.ts` → "sends the Pemohon preset to Tiket saya (AC7)" |
| BB8 | AC8 | main | Only `activity-log:read` | Log Aktivitas | Navigate to `/activity-log` | PASS | `home-redirect.test.ts` → "sends only activity log read to Log Aktivitas, the first visible destination (AC8)"; `sidebar.permissions.test.ts` → "names the first visible destination in sidebar order (AC8)" |
| BB9 | AC9 | boundary | Only `notification:read` (no sidebar link) | Profil | Navigate to `/me` | PASS | `home-redirect.test.ts` → "sends only notification read to Profil, because no sidebar link is visible (AC9)" |
| BB10 | AC10 | negative | Regular account with no key | Akses Ditolak, no navigation | Home renders nothing and does not navigate; the shell shows Akses Ditolak without the sidebar | PASS (Vitest and browser) | `home-redirect.test.ts` → "renders nothing and does not navigate for a regular account without keys (AC10)"; `layout/application-shell.test.tsx` → "shows Akses Ditolak, without the sidebar, for a session with no Ticketing key" |
| BB11 | AC11 | boundary | `/me` still pending | Loading state, no redirect | `role="status"`, no navigate | PASS | `home-redirect.test.ts` → "shows a loading state, without a redirect, while /me is not loaded (AC11)" |
| BB12 | AC12 | permission | Pemohon, Staf IT, Admin IT without the key open `/ticket/dashboard` | Guard returns to `/`, which opens their ticket page; no loop | Redirect to `/` before any card request; `/` resolves to the ticket page (BB6, BB7) | PASS (Vitest and browser) | `ticket/dashboard/dashboard.route.test.ts` → "redirects %s before any card request" (an IT Staff, a Requester, an IT Admin without the dashboard key) |
| BB13 | AC13 | permission | Pemohon and Staf IT search the menu | Neither dashboard appears | Hidden in sidebar and search | PASS | `use.navigation.test.tsx` → "hides Dasbor IT in the sidebar and the menu search for the %s (AC13)" |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1 | `apps/web/src/components/layout/sidebar.config.ts:71` | The Dashboard `/` entry and its `home` gate are gone; Dasbor IT is the first item | `sidebar.permissions.test.ts` → "has no greeting entry" | PASS | |
| WB2 | BR2 | `apps/web/src/features/auth/home-page.ts:25` | Effective `dashboard:read` true → Dasbor IT; false → next rule | `home-page.test.ts` → AC2, AC3, AC4, is_system invariant | PASS | |
| WB3 | BR3 | `apps/web/src/features/auth/home-page.ts:28-31` | read-all, then read-assigned, then read-own, from the session keys | `home-page.test.ts` → AC5, AC6, AC7 | PASS | |
| WB4 | BR4 | `apps/web/src/features/auth/home-page.ts:32-33`, `apps/web/src/components/layout/use.navigation.ts:27-31` | Other `ticketing:` key → first visible destination, else Profil | `home-page.test.ts` → AC8, AC9; `sidebar.permissions.test.ts` → AC8, AC9 | PASS | |
| WB5 | BR5 | `apps/web/src/app/(application)/index.tsx:19-24`, `home-page.ts:35` | No session → loading; denied → null | `home-redirect.test.ts` → AC10, AC11; `home-page.test.ts` → "ignores a key outside the Ticketing prefix" | PASS | |
| WB6 | BR6 | `apps/web/src/app/(application)/ticket/dashboard.tsx:10`, `apps/web/src/features/auth/require-permission.ts:45` | Guard without the key → redirect to `/`; API denial unchanged | `ticket/dashboard/dashboard.route.test.ts` → "redirects %s before any card request"; the backend 403 tests of the dashboard are unchanged | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| fe | `docs/reviews/2026-12-21-single-it-dashboard-fe-security.md` | 0 | PASS |

CODE review (another model family): `codex:gpt-6-luna` (medium), round 2, verdict APPROVED, record
`docs/reviews/2026-12-21-single-it-dashboard-code-r2.md` (round 1: `docs/reviews/2026-12-21-single-it-dashboard-code-r1.md`, F1 rejected with evidence).

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | BB2, BB5, BB10, BB12 | The plan's browser check with the presets did not run | QA | fixed 2026-12-22: browser run PASS (Environment) |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-22.

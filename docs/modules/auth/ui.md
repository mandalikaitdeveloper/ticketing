# Auth (SSO session) — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Feature code: `apps/web/src/features/auth/`, `apps/web/src/features/me/`.
Routes: `apps/web/src/app/(auth)/`, `apps/web/src/app/(application)/index.tsx`,
`apps/web/src/app/(application)/me/`. QA report of the DRP foundation: `docs/qa/<YYYY-MM-DD>-drp-foundation.md` (in `drp-mwsh`).

Ticketing has no login form. ERP-FLAMBOYAN shows the login (`api.md` → Login). The screens below are
the Ticketing side of the SSO session, the dashboard, and the profile. The activity log and
integration client screens keep their layout; only their permission keys change (plan, ADR 0007).

## Screen flow

> Since 2026-12-21 the home rule is in [dashboard `ui.md`](../dashboard/ui.md#screen-flow) (plan `single-it-dashboard`). The home route shows no greeting. Where the text below says otherwise about `/`, the greeting, or the entry "Dashboard", the dashboard docs win.

```mermaid
flowchart LR
  any["Any Ticketing route, no session"] -->|"guard"| erp["ERP login / authorize (ERP web)"]
  erp -->|"code"| cb["/api/auth/sso/callback"]
  cb -->|"session started"| dash["/ → home page of the keys"]
  cb -->|"refused or invalid"| err["/auth/sso-error"]
  err -->|"Coba lagi"| erp
  dash -->|"user menu: Profil"| me["/me Profil"]
  me -->|"Kelola profil di ERP"| erpme["ERP profile (new tab)"]
  dash -->|"user menu: Keluar"| erpout["ERP end-session"]
  erpout -->|"post-logout redirect"| out["/auth/signed-out"]
  out -->|"automatic redirect"| erp
```

Entry point: every user enters through the guard. ERP decides who may
enter (plan BR13). Ticketing reads the permission keys of the ERP token (ADR 0023). The first matching key decides the home page (`docs/modules/navigation.md` → Home page).

## Screens

| Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|
| `/` (`app/(application)/index.tsx`) | Goes to the home page of the keys of the session; without a Ticketing key, Akses Ditolak ([navigation.md](../navigation.md) → Home page). It shows no page of its own; the greeting was removed on 2026-12-21 | session | – | implemented |
| `/me` (`app/(application)/me/index.tsx`) | Profile, read-only | session | open the ERP profile | implemented |
| `/auth/signed-out` (`app/(auth)/auth/signed-out.tsx`) | Spinner during the redirect to ERP login | none | automatic | implemented |
| `/auth/sso-error` (`app/(auth)/auth/sso-error.tsx`) | Message after a refused or failed SSO login | none | Coba lagi | implemented |
| Topbar user menu (`components/layout/`) | Identity and session actions | session | Profil, Buka ERP, Keluar | implemented |
| `/login` | Removed; the router shows the not-found page | – | – | implemented |

## Elements

### Dashboard `/` (removed on 2026-12-21)

Removed by plan `single-it-dashboard`: `/` only redirects ([dashboard `ui.md`](../dashboard/ui.md#screen-flow)). The text below is the record of the removed page.

Floorplan: initial page (one greeting, no list, no KPI; plan BR9). From S2, S5, and S6 a
holder of a ticket read key lands on another home page ([rbac/ui.md](../rbac/ui.md) → Home page by keys).
The sidebar entry "Dashboard" shows only to a person who lands here (rbac BR12; user, 2026-12-17).

```wireframe
Sidebar @sidebar | Dashboard @primary
Ringkasan @muted
Dashboard
Selamat datang di Ticketing · per 17 November 2026 @muted
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title block | `brand.name`, today's date (client clock) | – (no data request) | session | AC9, AC10 |
| Greeting | fixed text "Selamat datang di <brand.name> · per <today>" (the built screen shows no session `name`) | – | session | AC10 |

### Profile `/me`

Floorplan: object page, display only (plan BR16). No edit control, no form.

```wireframe
Sidebar @sidebar | Profil @primary
Header: name | Kelola profil di ERP @secondary
Section Identitas: Nama | Email
Section Jabatan: Divisi | Jabatan | Akses sistem @muted
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Header | `name` | – | session | AC22 |
| Identitas | `name`, `email` | `GET /api/app/me` | session | AC22 |
| Jabatan | `division`, `position`, `is_system` (shown as "Akses sistem" only when true) | `GET /api/app/me` | session | AC16, AC22 |
| Kelola profil di ERP | `erp_profile_url` (the ERP profile page `ERP_WEB_URL/me`) | open in a new tab (`rel="noopener noreferrer"`) | session | AC22 |

### Topbar user menu

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Trigger | `name`, initials | – | session | – |
| Profil | – | → `/me` | session | AC22 |
| Buka ERP | `erp_web_url` | navigate in the same tab; hidden when the URL is not http or https | session | addendum T34 |
| Keluar | – | `POST /api/auth/logout` → browser to `end_session_url` | session | AC24 |

"Keluar" asks for confirmation only when the ticket form contains unsaved text.
A centered spinner hides the current screen during logout. A failed request restores the screen and shows an error.
If the browser restores the page from the back-forward cache during logout, the page reloads. The reload runs the session check again.

### Logout callback `/auth/signed-out`

ERP returns the browser here after logout. The same spinner stays visible while the browser replaces the callback with the SSO login URL.
This redirect does not count as an attempt of the SSO loop breaker. It is the one planned step after the ERP logout, not a loop.
If the API cannot provide the ERP end-session URL, Ticketing shows the incomplete-logout message.
The API then returns `ERP_POST_LOGOUT_REDIRECT_URI` instead. Ticketing finds it by the path `/auth/signed-out` only,
because the configured origin can differ from the page origin.

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Spinner | Kembali ke halaman masuk… (screen readers) | automatic navigation to `GET /api/auth/sso/login` | none | AC25 |

### SSO error `/auth/sso-error`

Floorplan: message page. The `reason` search param picks the text. A missing or unknown value
shows the generic text "Proses masuk tidak berhasil. Coba lagi." The API redirects here with no
`reason` when the IP rate limit refuses a login or callback navigation (auth BR12). "Coba lagi"
always starts a new login.

```wireframe
Card: Tidak bisa masuk ke Ticketing
<text by reason> @muted
Coba lagi @primary
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Message | `reason`: `access_denied` → "Akun Anda tidak punya akses ke Ticketing. Hubungi admin ERP."; `invalid_request` → "Permintaan masuk tidak valid atau sudah kedaluwarsa. Coba lagi."; `provider_error` → "ERP tidak dapat dihubungi. Coba lagi beberapa saat lagi." (FRM §XII, LG-07; `docs/prd/frm-it-03-rev01.md` section 2 item 8); `auto_login_stopped` (web-only: the loop breaker stops the third automatic login inside 30 s, or `sessionStorage` is blocked) → "Masuk otomatis dihentikan karena terlalu banyak percobaan. Klik Coba Lagi untuk masuk."; a missing or unknown `reason` → "Proses masuk tidak berhasil. Coba lagi." (never renders the value) | – | none | AC8, AC12, AC13, AC14, AC15, AC18 |
| Coba lagi | – | starts a new login: browser to `GET /api/auth/sso/login` | none | AC12 |

`reason=logout_incomplete` is a web-only value; the API never sends it. The Ticketing session has
ended, but ERP was not reached, so the ERP session can still be active. The page has no login
action: on a shared computer, a new login could reuse the ERP session of the previous user.

```wireframe
Card: Keluar belum selesai
Anda sudah keluar dari Ticketing, tetapi ERP tidak dapat dihubungi. Sesi ERP Anda mungkin masih aktif. Tutup browser agar akun Anda tidak dipakai orang lain. @muted
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Message | `reason=logout_incomplete` → the text above | – (no action) | none | AC24 |

## Permission matrix

Ticketing has no role: the rights come from the ERP keys ([rbac](../rbac/README.md) BR1). The columns are ERP Jabatan by the Ticketing keys they hold. An `is_system`
Jabatan passes every non-actor key (rbac BR8) and is not listed.

| Action (permission) | Ticketing user (`sso:ticketing:access` only) | Integration admin (`ticketing:integration:*`) | Auditor (`ticketing:activity-log:read`) |
|---|---|---|---|
| open the home page of the keys (one `ticketing:` key) | deny (Akses Ditolak) | allow (first visible menu entry, else Profil) | allow (Log Aktivitas) |
| open Profil (session) | allow | allow | allow |
| Keluar (session) | allow | allow | allow |
| read activity log (`ticketing:activity-log:read`) | deny | deny | allow |
| clean activity log (`ticketing:activity-log:clean`) | deny | deny | deny |
| read integration clients (`ticketing:integration:read`) | deny | allow | deny |
| manage integration clients and keys (`ticketing:integration:manage`) | deny | allow | deny |

## List loading mode (user decision, FD04)

No new list screen. The activity log and integration client lists keep their current mode.

## Forms

None. Ticketing has no profile form and no login form.

## States

| Screen | Loading | Empty | Error | No permission |
|---|---|---|---|---|
| Shell (guard) | full-page spinner while the refresh cookie bootstrap runs | – | refresh 401 → browser to `GET /api/auth/sso/login?return_to=<current path>` | – |
| Home `/` | the shell loading indicator until `/me` answers; no redirect before | – | the shell error | – |
| Profil | skeleton of the two sections | – | `Alert` "Profil tidak bisa dimuat. Muat ulang halaman." | – |
| Keluar | button busy | – | toast "Gagal keluar. Coba lagi." and the session stays | – |
| Kept screens | unchanged | unchanged | unchanged | sidebar hides the menu; direct URL shows the standard 403 page |

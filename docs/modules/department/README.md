# Department

Status: implemented ([`docs/plans/2026-12-16-ticket-roles-department.md`](../../plans/2026-12-16-ticket-roles-department.md), approved 2026-12-16; BE merged in PR #106, FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18)
Owner modules: backend `apps/api/src/modules/application/department/` (sub-feature `person/`), contract `packages/shared/src/department/`, frontend `apps/web/src/features/department/`
Base paths: `/api/app/departments`, `/api/app/persons`
Design: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md); decision record `docs/architecture/0012-person-directory-and-roles.md`
Plans: [`2026-12-16-ticket-roles-department`](../../plans/2026-12-16-ticket-roles-department.md). Slice S1 of `docs/prd/README.md` → Delivery slices (milestone `ticket-roles-department`)

## Purpose

Ticketing has no role. It had no person list and no department before slice S1. Slice S1 adds the local
person directory, the departments, and the initial categories. Access follows the per-action keys of
[rbac](../rbac/README.md) (2026-12-17). The Requester, IT Staff, and IT Admin names are ERP Jabatan presets of keys.
Every later slice needs these data. Access is controlled through ERP permission keys only: there is no approval step (Q11).

## Problem and impact

- **Problem.** After an ERP login, Ticketing knows only a session snapshot (`SsoSession`). It has no person that other
  records can point to, no department, and no category. The session rows are deleted 30 days after the session ends, so they cannot serve as a directory.
- **Who has it.** The IT Admin cannot choose an IT Staff. The Requester has no home page. Later slices cannot show the department of a person (calendar, dashboard, ticket detail). The teams of S2 to S6 cannot start.
- **Outcome.**
  1. A person who logs in lands on the home page that their keys give (rbac BR12).
  2. Ticketing knows each person that holds a Ticketing key after the first login (D1, user decision 2026-12-16).
  3. The IT Admin sees one department per ERP division and sets its display name.
  4. The five initial categories exist.
- **Success signal.** The test accounts behave as FRM-IT-03 §XXII and LG-01 to LG-04 describe: P1 (Requester), S1 (IT Staff), A1 (IT Admin), N1 (no key, 403). S3 shows in the IT Staff list only after the first login (TG-10).
- **Non-goals.** Tickets and assignment (S2, S5). The approval flow: it is removed from the product (Q11). Category settings screen (S8). Organization isolation between deployments (open decision S09). Any change in ERP. Local login. Email or WhatsApp notification. A head or backup setting in Ticketing.
- **Affected modules and data.** `auth` (the callback writes the person), `me` (session identity gives the key list), the permission catalog and the ERP manifest in `packages/shared/src/rbac/`, the sidebar and the home page in `apps/web`, and new data for persons, departments, and categories. Details: `Codebase findings`.

## Codebase findings

CodeGraph was not used: `/Users/mandalika/Documents/Mandalika/ticketing` has no `.codegraph/` index, so `codegraph explore` answered "not available". Findings come from text search and file reads. [Certain]

### Exists

- The catalog holds four foundation keys only: `ticketing:activity-log:*` and `ticketing:integration:*` (`packages/shared/src/rbac/permissions.ts:1-9`). The manifest file lists the same four keys (`docs/integration/ticketing-permissions.json`). No Requester, IT Staff, or IT Admin key exists.
- The ERP manifest is built from the catalog, the levels, and the prerequisites (`packages/shared/src/rbac/sso-manifest.ts`, `permission-levels.ts`, `permission-dependencies.ts`). A new key needs a line in both data files. The file never lists `sso:ticketing:access` (ADR 0011 item 2).
- The SSO callback reads these claims: `sub`, `sid`, `email`, `name`, `erp_is_system`, `erp_division`, `erp_position`, `app_permissions` (`apps/api/src/modules/auth/sso/sso.schema.ts:19-28`). Keys outside the catalog are dropped (`sso.service.ts:101-112`). A new catalog key reaches Ticketing only after the ERP admin uploads the manifest and gives the key to a Jabatan.
- `erp_division` and `erp_position` may be null in the Ticketing schema (`nullish`, `sso.schema.ts:25-26`).
- `SsoSession` stores `sub`, `email`, `name`, `is_system`, `division`, `position`, and `permissions`, and ends with a reason `LOGOUT`, `BACKCHANNEL`, or `REUSE` (`apps/api/prisma/schema.prisma:78-105`). Session rows are deleted 30 days after the end (`docs/modules/auth/README.md` → BR9).
- `GET /api/app/me` returns the session identity (`apps/api/src/modules/application/me/me.service.ts:15-36`). The `role` claim of the access token is display text `<division>/<position>`, not a Ticketing role (`apps/api/src/modules/auth/auth.service.ts:29-30`).
- `requirePerm` and `requireAnyPerm` let an `is_system` account pass every check (`apps/api/src/middleware/permission.ts:12`, `:25`).
- The sidebar is a static tree. An item hides unless the user holds its `perm`. There is no role concept (`apps/web/src/components/layout/sidebar.config.ts:46-71`). The home page `/` is the greeting dashboard.
- ERP side (read only): every Role has one required Division, and each account has one Role. So every ERP account has exactly one division (`ERP-FLAMBOYAN/apps/api/prisma/schema.prisma:235`, `:244`, `:255`).
- ERP side: the ID token carries the division slug and the Jabatan slug only. It carries no division name and no division id (`apps/api/src/modules/oidc/token/token.service.ts:285-292`, `discovery.service.ts:19`).
- ERP side: a division is a tree (`parent_id`, `schema.prisma:201`). The claim holds the division of the account itself, not its parent.
- ERP side: an update of a division changes only `name` and `parent_id`, never the slug (`division.service.ts:205`). ERP hides a division only when it has no account (`division.service.ts:231`). The division `system` exists for `is_system` Jabatan (`division.service.ts:20`).
- ERP side: ERP sends a back-channel logout to each app on account suspend and on a Jabatan key change (`docs/modules/sso/README.md:234`, BR21 at `:292`).
- ERP side: the claim `app_permissions` holds only the keys of the audience app (`docs/modules/sso/README.md:289`, BR18). An account reaches Ticketing only when its Jabatan holds the access key `sso:ticketing:access` (BR6, `:278`).

### Reuse

- The SSO callback and `startSession` are the one place that sees every login. The person update belongs there (`sso.service.ts:101`).
- `requirePerm`, `hasPerm`, and `<Can>` gate the new screens. `filterSidebarItems` already filters by key.
- The ERP manifest generator (`bun run --cwd packages/shared manifest`) already writes the key file for ERP.

### Affected

- `auth/sso` (the callback; the back-channel logout stays unchanged), `me` (identity), `packages/shared/src/rbac/*` (three new keys, levels, prerequisites, manifest, tests), `apps/web` sidebar and home page, and `docs/integration/ticketing-permissions.json`. ERP is not changed (D1).
- No other module calls the callback code path. The blast radius is the auth module and its tests. Callers were not listed with CodeGraph. [Likely]
- Outside this module (not edited here): the removal of approval changes `docs/product-context.md`, `docs/prd/README.md`, and the plan of the other slices. See "For ARC".

### Not found

- Any person, department, or category table, route, or screen. No Requester, IT Staff, or IT Admin key. No role concept in the web app. No hard-coded organization or division slug.
- A division name in the ID token.
- A seed mechanism: the repo has migrations only and no seed (`AGENTS.md` → Monorepo orientation). The initial categories must come from a migration or from startup code. Design decides.

### Practice

- Practice: `sub` is "a locally unique and never reassigned identifier within the Issuer for the End-User". Key a local person on `sub`, not on `email`. OpenID Connect Core 1.0 §2, <https://openid.net/specs/openid-connect-core-1_0.html> (read 2026-12-16). [Certain] §5.7 (claim stability) was not read in this session; the advice that other claims such as `email` can change comes from memory. [Likely]
- Practice: just-in-time provisioning updates the user profile only at sign-in. It gets no signal when a person leaves, so a departed person stays until someone removes it. SCIM covers deprovisioning. Auth0 Intro to IAM, <https://auth0.com/intro-to-iam/scim-provisioning-vs-just-in-time>; WorkOS guide, <https://workos.com/guide/scim-vs-jit>; Descope docs, <https://docs.descope.com/sso/jit-provisioning> (search results read 2026-12-16; pages not opened). [Likely]
- Practice: collect and keep personal data only as far as the stated purpose needs. UU 27/2022 Pasal 16 ayat (2) sets limited and specific purpose. Pasal 43 requires deletion when the data no longer serves the purpose. Source: <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022>. The article numbers come from a secondary summary (hukumonline) and not from the primary text. [Likely]
- Practice: deny by default and check access on the server at each request. OWASP Authorization Cheat Sheet, <https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html> (cited by `docs/modules/auth/README.md` and the ERP SSO README).
- Practice: FRM-IT-03 §IV, §XII, §XVI, §XVII and §XXII hold the company rules for this slice (`K` and `R` marks).

### Recommendation (after round 2)

1. Use the per-action keys only; no role is derived. History: S1 derived a role from three role keys, with the order IT Admin, IT Staff, Requester (FRM-IT-03 §XII); replaced by rbac BR1 (2026-12-17).
2. Key the local person on ERP `sub` and update it in the SSO callback at each login (D1). Create no row for a first login without a key, except for an `is_system` account: it always gets a row (Q14, superseded 2026-12-16).
3. Create one department per ERP division slug at the first login of a person with that slug (user, Q1). A department has a slug and a display name only.
4. Keep categories as data with an active flag from the start, so S8 adds only a screen. FRM-IT-03 §XIII lists `categories` with `is_active`.

### Weak points of the request

Open or new after the round-2 answers:

1. **Approval is removed: a `K` rule changes, and the process owner did not confirm it in writing.** FRM-IT-03 line 523 (`K`) says the head approves. Gap 6 of FRM-IT-03 §XI ("Akses dan proyek berjalan tanpa izin") and problem 2 of the SA draft ("Akses diberikan tanpa izin atasan") come back. The only check left is the IT Admin, who can reject a ticket (T5). The management outcome "jejak audit persetujuan akses" of the SA draft (§2.1) and KPI-01 no longer apply. The user decided it; asked whether the process owner agreed, the user answered "iya intinya lewat rbac saja". The start bundle must show this.
2. **The change reaches other slices and files.** S4 disappears, S5 depends on S2, and the status `pending_approval` and the transitions T2, T3, T16 go away. This module does not edit those files. See "For ARC".
3. **The whole access control now sits in ERP.** A wrong grant of an IT Admin key or an IT Staff key in ERP gives a person those rights in Ticketing. Ticketing cannot detect it (AB8).
4. **The `is_system` bypass.** `requirePerm` lets an `is_system` account pass every key check, including a future create-ticket check (`permission.ts:12`). S2 must add an explicit block (BR14).
5. **FRM-IT-03 §XII says a session lasts 8 hours (`R`). Ticketing keeps 12 hours** (`docs/modules/auth/README.md` → BR6, plan D3). The user confirmed the deviation (Q16, `Deviation from FRM-IT-03`). Impact for S1 is low.
6. **A person who left the company stays in the IT Staff list.** Ticketing hides nobody automatically (Q12). A person leaves the list only when an ERP admin removes the IT Staff key AND the person logs in again. After an ERP suspend the person never logs in again, so the row stays. The IT Admin reads the date of the last login and judges. Source: user choice Q12 ("Tampilkan semua + login terakhir"). Known limit, accepted. Follow-up, later and outside S1: ERP adds a logout reason claim to the logout token (the token has only `sid` and `sub`), so that Ticketing can tell a suspend from a normal logout.
7. **The slice carries four small features** (keys and menu, person directory, departments, categories). It fits the Full tier. No split is proposed. `feature-design` should keep them as separate feature folders.

Resolved: the stale directory (Q12, BR7, BR13), the missing division name (Q1, BR9), the tree of divisions and the dead FRM fallback (Q1, BR8, BR10), the `is_system` account (Q2, BR14), the IT-division gap (Q5, BR15), the head rules of FRM §VII (void by Q11), the approval keys (void by Q11), the person without a division (Q7, BR3, BR10), and the first login without a key (Q8, BR4).

## Deviation from FRM-IT-03

The user changed the rules below on 2026-12-16 (round 2 Q11, and Q16). A `K` rule changes in the first five rows. The start bundle must show these rows.

| FRM-IT-03 text | Mark | Decision of the user |
|---|---|---|
| Line 523: "Penyetuju adalah kepala departemen pemohon" and "Cukup satu tingkat persetujuan" | `K` / `R` | Changed by the user. There is no approval. Access and Project tickets go straight to "Baru" like the other types. Question: "Who approves Access and Project requests?" Answer: "No approval at all." Asked whether the process owner approved, the user answered: "iya intinya lewat rbac saja" (yes; access is controlled through RBAC only). |
| Lines 524-525: the IT Admin fills the department list in Pengaturan with the head and the backup approver, because version 1 takes no other data from ERP | `R` | Void. A department has no head and no backup approver. |
| Line 526: head and backup approver must have logged in before they can be chosen | none | Void. |
| Lines 527-528: the requester cannot approve own ticket; a head's ticket goes to the backup approver | `R` | Void. |
| Lines 529-530: the IT Admin picks another approver when none is set; the IT Admin can still reject an approved request | `R` | The first part is void. The IT Admin still rejects a ticket (T5, `docs/product-context.md`). |
| §XII (SSO data table): "Jika SSO tidak mengirim departemen, Admin IT mengisi departemen setiap pengguna di Pengaturan" | `R` | Void. A person without an ERP division signs in normally and has no department (Q7: "use RBAC only", BR3, BR10). The IT Admin fills no department per person. Recorded 2026-12-17 (`docs/prd/frm-it-03-rev01.md` section 2 item 9). |
| §XII: a session lasts 8 hours | `R` | Kept at 12 hours, as for every ERP satellite app (`docs/modules/auth/README.md` → BR6). The user confirmed the deviation on 2026-12-16 (Q16). The limit is the env value `SSO_SESSION_MAX_AGE_SEC`. |

Also affected, outside S1 (flagged in "For ARC"): FRM-IT-03 §IV (the actor Penyetuju), §V (approval "Wajib K" for Access and Project), §VI step 2, §VII (status "Menunggu persetujuan", T1 to the status, T2, T3, T4 from it, T16), §XVII (Persetujuan screen), and §XXII (test accounts K1 and K2). The line numbers are those of `/tmp/ticket-roles-department/frm-it-03.txt`, the text of FRM-IT-03 §VII (Aturan persetujuan).

## Actors and permissions

The keys are in `packages/shared/src/rbac/permissions.ts`. The Actor column names the Jabatan presets of [rbac](../rbac/README.md). Scope follows S05: a person with the Requester preset reads no person list. The names that a Requester sees are on own tickets and in the IT work calendar (S11 BR9).

| Actor | Can | Permission key | Scope (S05) | Status |
|---|---|---|---|---|
| Requester preset | See the home page and menu that the keys give | `ticketing:ticket:read-own`, `ticketing:calendar:read`, `ticketing:notification:read` | own session | implemented |
| IT Staff preset | See the home page and menu that the keys give | `ticketing:ticket:read-assigned`, `ticketing:calendar:read`, `ticketing:notification:read` | own session | implemented |
| IT Admin preset | See the home page and menu that the keys give; read the person lists; set the display name of a department | `ticketing:ticket:read-all`, `ticketing:department:read`, `ticketing:department:manage`, `ticketing:person:read` | all departments | implemented |
| ERP account with an `is_system` Jabatan and no Ticketing key | Passes every key that is not an actor key, so it reads and updates departments and reads persons like the IT Admin (Q2, rbac BR8). Its home page is Dashboard (rbac `ui.md`). Never acts as a Requester, never works on a ticket, and never replies. It has a person row without keys (Q14 superseded); it is not in the IT Staff list | none (bypass of `requirePerm`, `permission.ts:12`) | all departments | implemented |
| ERP account without a Ticketing key and without `is_system` | Has a session and the Akses Ditolak page. Every key-guarded endpoint answers 403 | none | none | implemented |

A system position passes every permission check. Do not use it to show a 403 or a hidden control.

## Scope

In scope:
- The per-action keys in the catalog and the ERP manifest (rbac). History: S1 planned three role keys.
- The menu and the home page from the keys.
- The local person directory, updated at each login (D1), with the date of the last login (Q12).
- Departments created from the ERP division, with a display name that the IT Admin sets.
- The initial category list, fixed, with no settings screen.

Out of scope:
- Tickets and assignment (S2, S5). The menu entries of those slices appear with their slice (BR19).
- Any approval, approver, head, or backup approver (Q11).
- The block on ticket creation for an `is_system` account (S2).
- Category settings screen (S8), holiday list (S8), and default targets (S5).
- A person edit screen. ERP owns persons and the keys.

## Business rules

For the planned change of BR17, see [ticket BR42 and BR43](../ticket/README.md#software-request-types-and-categories).

One rule per row. "Pending Qn" means a round-3 question can change the rule.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Ticketing has no role in code. A person has the rights of the keys that it holds. The three presets (Requester, IT Staff, IT Admin) are ERP Jabatan presets of keys (rbac BR1, BR6). History: S1 derived three roles from three role keys; replaced by per-action keys (rbac, 2026-12-17). | FRM-IT-03 §IV; rbac BR1, BR6 | guard | implemented |
| BR2 | A person who holds several keys gets the union of their rights. No role order exists and no key refuses another. History: the order IT Admin, IT Staff, Requester of S1 is replaced (rbac BR7, 2026-12-17). | rbac BR7 | guard + service | implemented |
| BR3 | Access depends only on the permission keys. A person with a valid ERP login, no Ticketing key, and no `is_system` flag holds no key: every key-guarded endpoint answers 403, and the web shows the Akses Ditolak page with a help hint and no menu. The ERP division is not a condition: a person without a division signs in normally. The exception is BR14: an `is_system` account passes every non-actor key without holding it. | FRM-IT-03 §XXIII LG-04; user Q7 ("use RBAC only") | service + web guard | implemented |
| BR4 | Each login that starts a session updates the person: name, email, ERP division, Jabatan, and permission keys. A first login without any Ticketing key creates no person, except for an `is_system` account: it gets a row at each login, also without a key (a history actor for S5). An existing person is always updated, also when its keys are removed. | D1 (user, 2026-12-16), `docs/prd/README.md:96-98`; user Q8, Q14 (superseded for `is_system`) | service | implemented |
| BR5 | Ticketing identifies a person by the ERP `sub`. The email is not the identity. | FRM-IT-03 §XIII (`erp_user_id` unique); OIDC Core §2 | DB constraint | implemented |
| BR6 | A person shows in the IT Staff list and in the employee list only after the first login. | D1; FRM-IT-03 §III, §XXIII TG-10 | service | implemented |
| BR7 | The IT Staff list shows every person that holds `ticketing:ticket:work` at their last login, with the date of that login. Ticketing hides no person automatically: the IT Admin judges. | FRM-IT-03 §XXII (S3), TG-10; D1; user Q12 | service | implemented |
| BR8 | Ticketing creates one department for each ERP division slug. It creates the department at the first login of a person with a slug that has no department. | user Q1 (2026-12-16) | service + DB constraint | implemented |
| BR9 | A person with `ticketing:department:manage` sets the display name of a department. Until a name is set, screens show the slug. The name cannot be empty. | user Q1 | service | implemented |
| BR10 | Each person belongs to the department of the slug of its last login. A person without a division has no department. | user Q1, Q7; FRM-IT-03 §III item 4 | service | implemented |
| BR11 | History: S1 added three role keys to the catalog and the manifest. Replaced by 28 per-action keys; the three `ticketing:role:*` keys are removed (rbac BR2, 2026-12-17). | FRM-IT-03 §XII; user Q11 | shared catalog | implemented |
| BR12 | A department has a slug and a display name only. It has no head, no backup approver, and no approval step. | user Q11 | scope | implemented |
| BR13 | Ticketing keeps the person while a ticket points to it. A ticket shows the CURRENT name of the person (A6). The row is kept, so the name never disappears from old tickets, also after the person loses every key. A later name change in ERP shows on old tickets too. The back-channel logout does not change the person. | user Q12; ERP `sso-session.service.ts:374` | service | implemented |
| BR14 | An ERP account with `is_system` and no Ticketing key passes every key that is not an actor key. It sees the menu entries of those keys, and its home page is Dashboard. It never creates a ticket, never works on a ticket, and never replies: those keys are actor keys. History: S1 gave it the role IT Admin; replaced (rbac BR8, 2026-12-17). | user Q2; rbac BR8, BR12 | service + web | implemented |
| BR15 | Ticketing makes no check on the ERP division. The rights come from the keys only (BR1, BR2). The ERP admin must not give the Requester keys to an IT Jabatan (rbac BR7). | user Q5 | operational rule for the ERP admin | implemented |
| BR16 | Only a holder of `ticketing:person:read` reads the person lists. Only a holder of `ticketing:department:manage` edits the display name of a department. One exception: the IT work calendar gives the name of the IT Staff of a shown ticket to every holder of `ticketing:calendar:read` (S11 BR9). | FRM-IT-03 §IV (Admin IT only for settings); UU 27/2022 Pasal 16 ayat (2); FRM-IT-03 §X (S11 BR9) | requirePerm | implemented |
| BR17 | Five categories exist at the start, all active: Akun dan akses, Aplikasi, Jaringan, Perangkat kerja, Lainnya. | FRM-IT-03 §V | migration | implemented |
| BR18 | S1 has no screen and no endpoint that changes a category. S8 adds the category settings (category BR1 to BR11). | `docs/prd/README.md` → S1 and S8 | scope | implemented |
| BR19 | The menu shows only screens that exist. S1 has the home page of the keys, and Pengaturan → Departemen for the holders of `ticketing:department:read`. Each later slice adds its entries ([ui.md](ui.md) → Menu). | user Q10; FRM-IT-03 §XVI | web | implemented |
| BR20 | A person without `ticketing:ticket:read-own` has no "Tiket saya" entry. A person without `ticketing:ticket:create` has no way to create a ticket. The IT Staff and IT Admin presets hold neither key. | FRM-IT-03 §IV, §XVI (`K`) | web + service | implemented |
| BR21 | The server checks the key on each request. A hidden menu entry is not access control. | OWASP Authorization Cheat Sheet; `AGENTS.md` (S01) | requirePerm | implemented |
| BR22 | A change of keys in ERP reaches Ticketing at the next login. ERP ends the Ticketing sessions of the Jabatan when its keys change. | `docs/modules/sso/README.md:292` (BR21 ERP); `docs/modules/auth/README.md` → BR4 | ERP + service | implemented |
| BR23 | `GET /api/app/me` field `division` holds the display name of the department of the person (BR9). A department without a display name shows the ERP slug of the session. A person with no division has no department, and the field is null. The wire shape does not change. | Rev.01 gap C5 | service | implemented |

## Acceptance criteria

QA scope: black box AC1 to AC33 except AC20 (verified in S2), white box BR1 to BR23 (QA report in `docs/qa/`).

Example persons: Rina, Dani (Requester, division `gudang`), Tono (Requester, `finance`), Dewi (Requester), Gita (Requester, no division).

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1 | Given account P1 holds only the Requester preset keys, when P1 logs in, then `/me` lists those keys, `/` goes to `/ticket` (the first matching read key is `ticketing:ticket:read-own`), and P1 sees the requester screens. The Dashboard shows no key or preset line. | home | QA black box (LG-01) |
| AC2 | BR1 | Given account S1 holds only the IT Staff preset keys, when S1 logs in, then `/me` lists those keys, `/` goes to `/ticket/worklist` (`ticketing:ticket:read-assigned`), and S1 sees the IT Staff screens. The Dashboard shows no key or preset line. | home | QA black box (LG-02) |
| AC3 | BR1 | Given account A1 holds only the IT Admin preset keys, when A1 logs in, then `/me` lists those keys, `/` goes to `/ticket/assignment` (`ticketing:ticket:read-all`), and A1 sees the IT Admin screens with Pengaturan. The Dashboard shows no key or preset line. | home | QA black box (LG-03) |
| AC4 | BR2 | Given an account holds the three presets, when it logs in, then it passes every route of the three presets (union rule), and `/` goes to `/ticket/assignment` (the first matching read key is `ticket:read-all`). | home | service test |
| AC5 | BR2 | Given an account holds the Requester preset and the IT Staff preset, when it logs in, then it passes the routes of both presets, the menu has "Tiket saya", and `/` goes to `/ticket/worklist` (the first matching read key is `ticket:read-assigned`) (union rule; replaces the S1 order rule, rbac BR7). | home | service test |
| AC6 | BR3 | Given account N2 has the ERP access key but no Ticketing key and is not `is_system`, when N2 logs in, then the login completes and `/me` answers 200 with an empty key list, the web shows the Akses Ditolak page with a help hint and no menu, and a call to a key-guarded endpoint answers 403. | Akses Ditolak page | route test + QA black box (LG-04) |
| AC7 | BR3 | Given Gita holds the Requester preset keys and her ID token has no `erp_division`, when Gita logs in, then she signs in with her keys and gets no 403 on them. | home | service test |
| AC8 | BR4 | Given Dewi logged in on 1 Dec with division `gudang` and the Requester key, and ERP moved her to `finance` on 10 Dec, when she logs in on 10 Dec, then one person record exists for her `sub` and its division is `finance`. | - | service test |
| AC9 | BR5 | Given a person logged in with email `a@x.id`, and ERP changed the email to `b@x.id` for the same `sub`, when the person logs in again, then the same record holds `b@x.id` and the count of records for that `sub` is 1. | - | service test |
| AC10 | BR6 | Given S3 holds the IT Staff key and never logged in, when A1 requests the IT Staff list, then S3 is not in it; after S3 logs in once, S3 is in it. | - (API only in S1) | QA black box through the API (TG-10) |
| AC11 | BR7, BR4 | Given S1 is in the IT Staff list, and ERP removed the IT Staff key of S1 but left the Requester key, when S1 logs in again, then the record of S1 is updated and S1 is not in the IT Staff list. This is the only way a person leaves the list. | - (API only in S1) | service test |
| AC12 | BR8 | Given no department exists, when Rina (`gudang`), Dani (`gudang`), and Tono (`finance`) log in one after another, then 2 departments exist, with the slugs `gudang` and `finance`. | Department list | service test |
| AC13 | BR9 | Given the department `gudang` has no name, when A1 opens Pengaturan → Departemen, then the row shows `gudang`; after A1 sets the name "Gudang" in the Ubah Nama dialog, every screen shows "Gudang" and `finance` still shows `finance`. | Department list, Ubah Nama dialog | route test + QA black box |
| AC14 | BR9 | Given the department `gudang`, when A1 sends an empty name, then Ticketing answers 422 and the name does not change. | Ubah Nama dialog | route test |
| AC15 | BR10 | Given Dewi logged in on 10 Dec with division `finance` (AC8), when A1 requests the person list, then Dewi belongs to the department `finance`. | - (API only in S1) | service test |
| AC16 | BR10 | Given Gita of AC7, when A1 requests the person list, then Gita has no department and no department is created for her. | - (API only in S1) | service test |
| AC17 | BR11 | History (replaced by rbac AC1, 2026-12-17): the S1 manifest listed 7 keys, three of them role keys. The manifest now lists the foundation keys and the per-action keys, and never lists `sso:ticketing:access`. | - | `sso-manifest.test.ts` |
| AC18 | BR12 | Given A1 opens Pengaturan → Departemen, then each row shows the slug and the display name only, with no head field and no backup field, and no endpoint sets them. | Department list | QA black box |
| AC19 | BR7, BR13 | Given S1 is in the IT Staff list, when ERP ends the session of S1 by back-channel logout (a suspend or a normal ERP logout), then S1 is still in the IT Staff list and the person record does not change. | - (API only in S1) | service test |
| AC20 | BR13 | Given a ticket points to S1 and S1 lost the IT Staff key (AC11), when anyone opens the ticket, then the ticket still shows the current name of S1, and after ERP renames S1 and S1 logs in, the ticket shows the new name (A6). | ticket detail (S2) | verified in S2 (S1 has no ticket table; not an S1 QA case). S1 proves the base: the person row stays and is never deleted |
| AC21 | BR7 | Given S1 last logged in on 1 Dec and S3 on 10 Dec, both with the IT Staff key, when A1 requests the IT Staff list, then each row shows its own date of last login. | - (API only in S1) | service test |
| AC22 | BR14 | Given account Z has `is_system` and no Ticketing key, when Z logs in for the first time, then Z passes the non-actor keys (department, person, settings), sees Pengaturan, and lands on the Dashboard at `/`, which shows no key or preset line (`homeFor`: `is_system` with no read key). Also, exactly one person record exists for Z with `is_system` true and no row in `person_permissions`, and Z is not in the IT Staff list. | home | service test |
| AC23 | BR14, BR20 | Given account Z of AC22, then the menu has no "Tiket saya" and no create-ticket entry. | menu | QA black box |
| AC24 | BR15 | Given Fira holds only the Requester key and her division is `it`, when Fira logs in, then Fira has the rights of her Requester keys: Ticketing makes no division check. | home | service test |
| AC25 | BR16 | Given S1 holds the IT Staff preset keys only (no `ticketing:department:manage`), when S1 sends a department name update, then the answer is 403. Given P1 (no `ticketing:person:read`) requests the IT Staff list, the answer is 403; without a session it is 401. | - | route test |
| AC26 | BR17 | Given the migration ran on an empty database, when A1 reads the categories, then exactly 5 exist, all active, with the names of BR17. | - | migration test |
| AC27 | BR18 | Given A1 opens Pengaturan, then it shows Departemen. From S8 it also shows Kategori (category AC1). | menu | QA black box |
| AC28 | BR19 | Given P1, S1, and A1 log in, when each opens the menu, then each sees only the entries of the held keys in [ui.md](ui.md) → Menu. P1 and S1 see no Pengaturan. | menu | QA black box |
| AC29 | BR20 | Given S1 or A1 is logged in, then the menu has no "Tiket saya" and no create-ticket entry. | menu | QA black box (LG-02) |
| AC30 | BR21 | Given the web menu hides Pengaturan from P1, when P1 calls the department endpoint directly, then the answer is 403. | - | route test |
| AC31 | BR22 | Given S1 holds an open session, and ERP removes the IT Staff key from the Jabatan at 09:00, when S1 sends a request at 09:01, then the answer is 401 and the next login shows the new keys. | - | QA black box (needs ERP) |
| AC32 | BR4 | Given an account without any Ticketing key and without `is_system` logs in for the first time, when the callback ends, then the callback completes and sets the session, `/me` answers 200 with an empty key list, the web shows the Akses Ditolak page, every key-guarded endpoint answers 403 (AC6), and no person record and no department exists (BR4). | Akses Ditolak page | service test |
| AC33 | BR23, BR9 | Given the department `gudang` has the display name "Gudang Pusat", when a person of that department reads `/me`, then `division` is "Gudang Pusat". When the department has no display name, then `division` is `gudang`. When the session has no division, then `division` is null. | profile page "Divisi" | route test |

## Abuse cases

Permissions and personal data are in scope, so AB1 and AB3 are mandatory.

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Self-escalation | A person with the Requester preset sends a key list, a `role` field, a division, or a department in a request body or header. | Ticketing refuses the body (422) or ignores the header. The keys and the division come from the session and the ID token only. | BR1, BR4, BR21 | route test | implemented |
| AB2 | Endpoint call without the key | A person with the IT Staff or Requester preset calls a department or person-list endpoint directly. | 403. The data does not change. | BR16, BR21 | route test | implemented |
| AB3 | Directory scraping | A Requester pages through the person list to read names and emails. | 403. No person data in the answer. | BR16 | route test | implemented |
| AB4 | Parallel first login | Two tabs finish the first login of the same `sub` at the same time. | One person record exists. Neither request gets a 500. | BR4, BR5 | service test (parallel) | implemented |
| AB5 | Out-of-order login | Login A (older claims) ends after login B (newer claims) for the same `sub`. | The record keeps the claims of the newer session start, not the older one. | BR4 | service test | implemented |
| AB6 | Parallel department creation | Two first logins of different persons with the same new slug finish at the same time. | One department exists for the slug. Neither request gets a 500. | BR8 | service test (parallel) | implemented |
| AB7 | Stale staff | A suspended IT Staff never logs in again, so the row keeps the `ticketing:ticket:work` key. | The person stays in the IT Staff list with the date of the last login (AC21). The IT Admin judges. Known limit, accepted (weak point 7). | BR7 | none (operational; AC21 covers the date) | accepted |
| AB8 | Wrong grant in ERP | The ERP admin gives an IT Admin key or an IT Staff key to a wrong Jabatan. | Not detected by Ticketing. Residual risk, accepted: access is controlled through ERP keys only (Q11). The ERP activity log shows the grant. | BR1, BR11 | none (operational) | accepted |

## SOP decisions

Written by `ARC`, 2026-12-16. The user answered D1 to D5 on 2026-12-16 (`Clarifications` Q12 to Q16).

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Delete strategy | `Department`: never. `Person`: no hard delete in S1, no mark and no status. `Category`: status `is_active`, no change path in S1. Retention job for a marked person with no ticket: open, decided in S2 | D11 | [data.md](data.md) |
| Ownership scope | No row-level scope. The department and person endpoints need their own key (`ticketing:department:read`, `ticketing:department:manage`, `ticketing:person:read`). `/me` reads only the own session. Ticketing has no tenant | S05, S09 | [api.md](api.md) |
| Permission keys (Q13) | History: three role keys. Replaced by per-action keys (rbac). `ticketing:department:read`, `ticketing:department:manage`, `ticketing:person:read` guard this module | S01, BR11 | `packages/shared/src/rbac/` |
| No role is stored | Ticketing has no role. The person keeps its keys in `person_permissions` and `is_system` (replaced `deriveRole` and the three flags, rbac 2026-12-17) | A02, D13 | [flow.md](flow.md), ADR 0023 |
| Directory write path | `src/lib/person-directory.ts` takes plain values and the transaction client; `auth` calls it inside `startSession` and the back-channel transaction | A02, A08, A05, D03 | [flow.md](flow.md) |
| Races | `ON CONFLICT` on `persons.sub` and `departments.slug`; a `WHERE last_login_at <= new` guard; no check-then-act | D12, D13, D14 | [data.md](data.md) |
| Raw SQL | Tagged templates only (`$queryRaw`, `Prisma.sql`, `Prisma.join`) for the two upserts | D04 | [flow.md](flow.md) |
| List pagination | `page`, `take` (max 100), fixed order with a tie-break, `PaginatedResponse`; no `sortBy` | D10, D05, FD04 | [api.md](api.md) |
| Free-text search index | No trigram index for `search` on `departments` and `persons`. The row count is bounded (one per ERP division, one per ERP account with a key). This is a deliberate exception to S22. Revisit when a table passes a few thousand rows | S22, D02 | [data.md](data.md) |
| Contract compatibility | History: S1 added `role` to the `.strict()` `/me` schema; rbac BR12 replaced it with the key list in one contract lock. The only client is `apps/web`, updated in the same branch; it does not parse at runtime | H06, L034 | [api.md](api.md) |
| Write endpoint | `PATCH /departments/:slug`; only `display_name`; writes the activity log; 422 on blank text; unknown slug gives 404 | H01, H02, H05, S05 | [api.md](api.md) |
| Person endpoint without a screen (Q15) | `GET /persons` ships in S1 as API only. The Consumer rule has no `Elements` row; the consumer is S5. AC10, AC11, AC15, AC16, AC19, AC21 need it | module-documentation rule 2 | [api.md](api.md) |
| `is_system` without a key (Q14, superseded 2026-12-16) | One person row with `is_system` true and no key row, and the department of its division when it has one. It passes the non-actor keys (BR14). It is not in the IT Staff list. A non-system login without a key still gets no row (Q8) | BR4, BR14, AC22 | [flow.md](flow.md) |
| Department at a first login without a key | No department is created. A department is created only when the person row is written | BR8, BR4 | [flow.md](flow.md) |
| Stale IT Staff rows (Q12) | No mark and no automatic hide. The list returns `last_login_at`; the IT Admin judges. The back-channel logout does not touch `persons` | BR7, BR13 | [flow.md](flow.md) |
| Session length (Q16) | Keep 12 h (`SSO_SESSION_MAX_AGE_SEC`, `docs/modules/auth/README.md` → BR6). FRM-IT-03 §XII says 8 h (`R`). The user confirmed the deviation. No code change in S1 | Q16 | `docs/modules/auth/` |
| 403 for a person without a Ticketing key | `/me` answers 200 with the session and an empty key list, so the shell shows Akses Ditolak. Each guarded endpoint answers 403 through `requirePerm` | S01, S05 | [api.md](api.md) |
| Backend layout | Top-level `department/` with a `person/` sub-feature; two routes mounted from the parent route | A01, A02 | [api.md](api.md) |
| Categories | A table and a migration seed only. No route, no screen, no shared schema in S1 | BR17, BR18 | [data.md](data.md) |

### Permission keys (Q13)

History: S1 put three role keys (`ticketing:role:requester`, `ticketing:role:it-staff`,
`ticketing:role:it-admin`) in the manifest. They are replaced by one key per action and data scope (rbac, 2026-12-17).
The key table, levels, and presets are in [rbac README](../rbac/README.md) → Actors and permissions.
The keys of this module are `ticketing:department:read`, `ticketing:department:manage`, and `ticketing:person:read`.

- The plan regenerates `docs/integration/ticketing-permissions.json` with
  `bun run --cwd packages/shared manifest`. ERP admin uploads it and gives the keys to Jabatan.
- BR15 stays an operational rule: never give a Requester preset to an IT Jabatan.

## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; `docs/prd/README.md` → S1 |
| C2 | Actors, permissions, scope | Clear | FRM-IT-03 §IV, §XII; user Q2, Q5, Q7, Q11 |
| C3 | Scope and non-goals | Clear | `docs/prd/README.md` → S1 scope; user D1, Q11 |
| C4 | Rules and examples | Clear | BR1 to BR22 each have an example in AC1 to AC32 |
| C5 | Data, lifecycle, delete strategy | Clear | Person lifecycle: user Q8, Q12 (BR4, BR7, BR13). Department lifecycle: ASSUMPTION A3. The delete strategy is a design choice (D11). |
| C6 | States and transitions | N/A | S1 has no status and no transition. The ticket statuses start in S2. |
| C7 | UX flow and list mode | Clear | Menu: user Q10 (BR19). List mode: user Q9 (paged). Screen flow, Elements, and states: `ui.md`. |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB8. Sources: the rules they test. |
| C9 | Integrations and background work | Clear | ERP claims and back-channel logout (`docs/modules/sso/README.md:234`, `:289`). No new queue, no Sheets, no S3. |
| C10 | Non-functional, privacy, compliance | Clear | Personal data of persons without a key is not stored (user Q8, BR4); an `is_system` account is the only exception (Q14 superseded). Source: UU 27/2022 Pasal 16 ayat (2) (secondary source). |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected; "For ARC" for the files outside this module. |
| C12 | Terminology | Clear | "Department" and "person" are in `docs/product-context.md`. No new term: the mark "akses berakhir" is removed (Q12). |
| C13 | Completion signal | Clear | AC1 to AC32 cover BR1 to BR22 (QA black box or an automated test per row). |

## Clarifications

### Session 2026-12-16

Round 1 (user answers, relayed by the coordinator):

- Q1 (D2, mapping of an ERP division to a department) → A: Option 1. One department per `erp_division` slug, created automatically at the first login of a person with that slug. The IT Admin sets the display name. Until named, screens show the slug. (user) Applied to BR8, BR9, BR10, AC12 to AC16.
- Q2 (`is_system` account without a Ticketing key) → A: Option 1. The account gets the IT Admin role, menu, and home page. It never acts as a Requester. S2 adds an explicit block on ticket creation, because the `requirePerm` bypass stays. (user) Applied to BR14, AC22, AC23. History: this answer used the S1 role; rbac BR8 replaced it, and BR14 holds the current rule.
- Q3 (head and backup approver) → A: "use RBAC": two ERP keys (approve and backup-approve), the approver found by the division of the requester and the key, several holders allowed, one level. (user) **Superseded by Q11.** Nothing of Q3 stays in the rules. Its follow-up answers Q3a to Q3f are void with it.
- Q4 (access ended) → **superseded by Q12.** Old answer: Option 1. Keep the person while tickets point to it. Mark the person "akses berakhir" when ERP ends the session by back-channel logout (suspend, Jabatan key change). Hide marked persons from the IT Staff list until the next login clears the mark. Old tickets keep the name. (user) Nothing of the mark stays. (The approver lookup part of this answer is void with Q3.)
- Q5 (IT division creating tickets) → A: Option 1. No division check. The role comes from the keys and the role order only. The ERP admin must not give the Requester key to an IT Jabatan. (user) Applied to BR15, AC24. History: this answer used the S1 role order; rbac removed it, and the rights come from the keys only (rbac BR1).

Round 2 (user answers, relayed by the coordinator):

- Q6 (approve key without the Requester key) → A: superseded by Q11. There is no approve key and no backup-approve key. A department head gets only the Requester key. (user)
- Q11 (new, asked by the orchestrator): Who approves Access and Project requests? → A: "No approval at all." Access and Project tickets go straight to the status "Baru" like the other request types. The approval slice S4 is removed. The IT Admin can still reject a ticket (T5). Authority: the user changes the `K` rule of FRM-IT-03 line 523 and the `R` rules of lines 524-530. Asked whether the process owner approved, the user answered "iya intinya lewat rbac saja". (user) Applied to BR11, BR12, `Deviation from FRM-IT-03`, weak point 1, "For ARC". Removed: the approval keys, the approver rules, the old abuse cases AB9 and AB10, and every AC that tested them.
- Q7 (person without ERP division) → A: "use RBAC only". Access depends only on the permission keys. A person without a division signs in normally and has no department. No login block. (user) Applied to BR3, BR10, AC7, AC16.
- Q8 (first login without any Ticketing key) → A: Option 1. No person row is created. An existing row is always updated, also when keys are removed. (user) Applied to BR4, AC11, AC32.
- Q10 (menu in S1) → A: Option 1. The menu shows only screens that exist: the home page per role, and Pengaturan → Departemen for the IT Admin. Other entries come with their slice. (user) Applied to BR19, AC28. History: "per role" is the S1 wording; BR19 holds the current rule (home page by keys).
- Q9 (list loading mode, D10) → not answered at that time; answered in round 3 (below).

Round 3 and the Ready stop (user, 2026-12-16):

- Q9 (list loading mode, D10, for the department list and the person list) → A: Option 1. List pages from the server (paged). Source: FRM-IT-03 §XI no. 21 (`R`). (user) Applied to `ui.md` → List loading mode and to C7. The person list has no S1 screen (`ui.md` → No person list screen); its mode applies when S5 shows it.
- Ready stop: "Ready untuk masuk desain? Ringkasan S1: peran Pemohon, Staf IT, dan Admin IT dari key ERP; daftar orang lokal dari login; departemen otomatis per divisi ERP (nama diatur Admin IT); tanpa persetujuan; 22 aturan (BR), 32 contoh uji (AC), 5 asumsi" → A: "Ya, lanjut ke desain". (user)

Design-choice answers (user, 2026-12-16, relayed by the coordinator; asked by `ARC` in the design):

- Q12 (D3, the mark "akses berakhir") → **Correction:** ERP sends a back-channel logout also on a normal ERP logout, and the logout token carries only `sid` and `sub`, no reason (ERP `apps/api/src/modules/oidc/queue/sso-session.service.ts:374`). So Ticketing cannot tell a suspend from a normal logout, and the mark of Q4 would hide a person who only logged out of ERP. A: "Tampilkan semua + 'login terakhir'" (user). Nothing is hidden automatically. The IT Staff list shows every person that holds the IT Staff key at the last login, with the date of the last login. The IT Admin judges. A person leaves the list only at their next login without the key (BR4). Supersedes Q4 and ASSUMPTION A4. Applied to BR7, BR13, AC19 to AC21, AB7, weak point 6. Removed: the "akses berakhir" mark, the field `access_ended_at`, and the back-channel step. Known limit: a person who left the company stays in the list (weak point 6). Later and outside S1: ERP adds a logout reason claim.
- Q13 (D1, names of the role keys) → A: Option 1. History: `ticketing:role:requester`, `ticketing:role:it-staff`, `ticketing:role:it-admin`; replaced by per-action keys (rbac, 2026-12-17). (user)
- Q14 (D2, an `is_system` account without a Ticketing key: person row?) → A: Option 1. No person row. This follows the answer of Q8 (no key, no row). The account still gets the IT Admin role (Q2, BR14). (user) Superseded for `is_system` by the Q14 entry of Session 2026-12-16 (S5 discovery). History: this answer used the S1 role; rbac BR8 replaced it, and BR14 holds the current rule.
- Q15 (D4, the person list endpoint without a screen) → A: Option 1. `GET /api/app/persons` ships in S1 as API only. AC10, AC11, AC15, AC16, AC19, and AC21 are tested through it. (user)
- Q16 (D5, session length) → A: keep 12 hours. This deviates from FRM-IT-03 §XII (`R`, 8 hours). The row is in `Deviation from FRM-IT-03`. It replaces ASSUMPTION A2. (user)

ASSUMPTION rows (the start bundle shows them):

- ASSUMPTION A1: An IT Admin that also holds the IT Staff key appears in the IT Staff list, because BR7 lists by key. S5 can change it. Source: [Guessing]; FRM-IT-03 §XXII does not say.
- ASSUMPTION A3: A department stays after its last person moves, or after ERP hides the division, because tickets point to it. Source: [Guessing]; the FRM stores the department on each ticket (§XIII).
- ASSUMPTION A6: A ticket shows the person's current name, not a copy taken at ticket creation. Source: orchestrator interpretation of the user's Q4 answer "old tickets keep their name" (the name does not disappear). S2 adds a name snapshot only if the user asks for it.
- ASSUMPTION A5 (for the start bundle): Access and Project tickets have no approval. The only check is the IT Admin, who can reject a ticket (T5). Source: user Q11 (the `K` rule change in `Deviation from FRM-IT-03`).

### Session 2026-12-16 (S5 discovery)

- Q14 (superseded for `is_system`) → A: an `is_system` account gets a person row at its login, also without any Ticketing role key, so it can be a history actor in S5 (assign, reassign, reject). It stays IT Admin (BR14) and never acts as a Requester. It is not in the IT Staff list unless it holds the IT Staff key. A non-system login without any key still gets no row (Q8 stands). User quote: "Gak mungkin tidak punya data orang boss, dia login erp saja sudah dipastikan punya akun". The user also said "Tidak, tetap Admin IT" when asked if it acts as a Requester. (user) Applied to BR4, AC22, the actor and edge-case rows, C10.

## Ready

Ready: 2026-12-16, user (SA Mikael) — the Definition of Ready holds (`feature-discovery` step 7). The user answered "Ya, lanjut ke desain" to the Ready question (see Clarifications).

Counts at Ready: 22 business rules (BR1 to BR22), 32 acceptance criteria (AC1 to AC32), 8 abuse cases (AB1 to AB8), 5 ASSUMPTION rows (A1 to A5). Coverage: C6 is N/A, every other category is Clear.

**Changed after Ready (2026-12-16, design-choice answers Q12 to Q16).** BR7 and BR13 changed, AC19, AC20, AC21, and AB7 changed, and A2 and A4 left the ASSUMPTION list. The counts now: 22 business rules, 32 acceptance criteria, 8 abuse cases, 4 ASSUMPTION rows (A1, A3, A5, A6). Old text and new text: the orchestrator report of that change.

Ready (re-confirmed): 2026-12-16, user. The user answered "Ya, Ready tetap berlaku" to the question of the orchestrator about the changed BR7 and BR13 (Q12). The user accepts the stale-row limit (weak point 6). The ERP logout reason claim is a later ERP change, outside S1.

### SA hand-off (team mode)

Position `SA`, 2026-12-16. Files: this README and `ui.md` (Screen flow, Elements, Permission matrix). Next: `ARC` (`api.md`, `data.md`, `flow.md`, SOP decisions, plan). The orchestrator writes the PRD row.

**Part A self-review (`feature-design` step 6)**

| Check | Result | Evidence |
|---|---|---|
| Every user answer appears in the docs, and every `Clarifications` entry still holds | pass | D1, Q1 to Q16 and the Ready answer are in `Clarifications`. Q3 and Q6 are marked superseded by Q11, Q4 by Q12. Each answer names the BR, AC, or `ui.md` section that applies it (Q9 → `ui.md` → List loading mode; Q10 → BR19, menu table). |
| No business rule or term is invented; each assumption is an `ASSUMPTION` row | pass | `ui.md` adds no rule. Terms come from `docs/product-context.md` (Pemohon, Staf IT, Admin IT) and FRM-IT-03 (Departemen). A1 to A5 stay as the only assumptions. `ui.md` makes these SA choices, which are wording or layout and not rules: no person list screen, a direct row button, the pill text "Belum Diberi Nama", and the text of the Akses Ditolak page. |
| Each acceptance criterion can be tested or checked as a QA black-box case | pass | All 32 rows have a "Covered by" cell. AC31 needs a live ERP session (QA black box). AC10, AC11, AC15, AC16, AC19, and AC21 run through the API (D4: Q15) because S1 has no person screen (`ui.md` → No person list screen). |
| With screens: every screen has its Screen flow entry and `Elements` table, every row names its data, and no permission matrix cell is empty | pass | Three screens and one dialog (Dashboard, Akses Ditolak page, Department list, Ubah Nama dialog) each have a flow node and an `Elements` table. The matrix has 6 actions by 4 roles, 24 cells, all `allow` or `deny`. |

Fixed during the review: the `Screen` column of AC6, AC10 to AC16, AC18, AC19, AC21, and AC27 named screens that S1 does not have ("IT Staff list", "person list", "Pengaturan"). They now name `ui.md` screens or "- (API only in S1)". AC10, AC11, AC15, AC16, AC19, and AC21 say "requests" and not "opens". The README header links `ui.md`. Search in the Elements table now names `search`.

**Open questions for the user:** none. All questions are answered.

**Items for ARC**

1. `docs/product-context.md`: drop the term Approver (Penyetuju). Drop the status `pending_approval` (Menunggu persetujuan) and the approval transitions. Drop the sentence that `access` and `project` need approval.
2. `docs/prd/README.md`: drop S4 (`ticket-approval`) from "Delivery slices" and drop the `approval` feature row. S5 then depends on S2, not S4. `ARC` decides whether to renumber. Close the GitHub milestone of S4. The row of this module gets `Next: ARC`.
3. FRM-IT-03 features and rules that leave the scope: F-08, F-09; transitions T2, T3, T16, and T4 from "Menunggu persetujuan"; rules BR-01 to BR-03 of the SA draft; QA cases BB-10 to BB-13, BB-15, and WB-03. Also KPI-01 and SA open issue 8 (approval deadline).
4. Set the names, levels, and prerequisites of the three role keys (`permission-levels.ts`, `permission-dependencies.ts`) and the group labels for the ERP manifest.
5. Operational rule for the ERP admin, for the ERP hand-off: never give the Requester key to an IT Jabatan (BR15).
6. S2 adds the explicit block on ticket creation for an `is_system` account (BR14).
7. Session length: FRM 8 hours versus Ticketing 12 hours (decided: Q16).
8. Derive `api.md` from the endpoint cells of `ui.md`: `GET /api/app/me` (add the role), list departments (`search`, `page`, `take`), update department display name, and the person lists with the date of the last login (API only in S1: IT Staff list and person list for the IT Admin). Also the lookup of persons that S5 needs.
9. Add the module to `docs/modules/README.md` (`feature-design` step 5). This file is outside the ownership of the `SA` worker.
10. `ARC` may add a person list screen if the plan needs it for QA. `SA` found no BR or AC that requires one.

**ASSUMPTION rows (copy)**

- A1: An IT Admin that also holds the IT Staff key appears in the IT Staff list, because BR7 lists by key. S5 can change it. Source: [Guessing].
- A3: A department stays after its last person moves, or after ERP hides the division, because tickets point to it. Source: [Guessing]; FRM-IT-03 §XIII.
- A6: A ticket shows the person's current name, not a copy taken at ticket creation. Source: orchestrator interpretation of Q4. S2 adds a snapshot only if the user asks.
- A5 (for the start bundle): Access and Project tickets have no approval. The IT Admin reject (T5) is the only check. Source: user Q11.

**Files that `ARC` must change outside this module:** `docs/product-context.md`, `docs/prd/README.md` (Delivery slices and the feature rows), `docs/modules/README.md`, and the FRM-IT-03 scope that leaves (items 1 to 3 above).

## Open questions

None. The "Items for ARC" in `## Ready` are tasks for `ARC`, not questions for the user.

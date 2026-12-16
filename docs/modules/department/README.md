# Department

Status: planned (no plan yet; `feature-plan` writes `docs/plans/2026-12-16-ticket-roles-department.md`)
Owner modules: backend `apps/api/src/modules/application/department/`, contract `packages/shared/src/department/`, frontend `apps/web/src/features/department/` (names provisional until `feature-design`)
Base path: `/api/app/departments` (provisional)
Plans: none yet. Slice S1 of `docs/prd/README.md` → Delivery slices (milestone `ticket-roles-department`)

## Purpose

Ticketing has no role, no person list, and no department yet. Slice S1 adds the Requester, IT
Staff, and IT Admin roles, the local person directory, the departments with their head and backup
approver, and the initial categories. Every later slice (S2 to S12) needs these data.

## Problem and impact

- **Problem.** After an ERP login, Ticketing knows only a session snapshot (`SsoSession`). It has no role, no person that other
  records can point to, no department, and no category. The session rows are deleted 30 days after the session ends, so they cannot serve as a directory.
- **Who has it.** The IT Admin cannot choose an IT Staff, a head, or a backup approver. The Requester has no home page. The teams of S2 to S6 cannot start.
- **Outcome.**
  1. A person who logs in lands on the home page of the role that their keys give.
  2. Ticketing knows each person after the first login (D1, user decision 2026-12-16).
  3. The IT Admin sees one department per ERP division and sets its head and backup approver.
  4. The five initial categories exist.
- **Success signal.** Four test accounts behave as FRM-IT-03 §XXII and LG-01 to LG-04 describe: P1 (Requester), S1 (IT Staff), A1 (IT Admin), N1 (no key, 403). S3 shows in the IT Staff list only after the first login (TG-10).
- **Non-goals.** Tickets, approval, and assignment (S2 to S5). Category settings screen (S8). Approver as a role (`docs/product-context.md`). Organization isolation between deployments (open decision S09). Any change in ERP. Local login. Email or WhatsApp notification.
- **Affected modules and data.** `auth` (the callback writes the person), `me` (session identity gets the role), the permission catalog and the ERP manifest in `packages/shared/src/rbac/`, the sidebar and the home page in `apps/web`, and new data for persons, departments, and categories. Details: `Codebase findings`.

## Codebase findings

CodeGraph was not used: `/Users/mandalika/Documents/Mandalika/ticketing` has no `.codegraph/` index, so `codegraph explore` answered "not available". Findings come from text search and file reads. [Certain]

### Exists

- The catalog holds four foundation keys only: `ticketing:activity-log:*` and `ticketing:integration:*`. No Requester, IT Staff, or IT Admin key exists (`packages/shared/src/rbac/permissions.ts:1-9`).
- The ERP manifest is built from the catalog, the levels, and the prerequisites (`packages/shared/src/rbac/sso-manifest.ts`, `permission-levels.ts`, `permission-dependencies.ts`). A new key needs a line in both data files. The file never lists `sso:ticketing:access` (ADR 0011 item 2).
- The SSO callback reads these claims: `sub`, `sid`, `email`, `name`, `erp_is_system`, `erp_division`, `erp_position`, `app_permissions` (`apps/api/src/modules/auth/sso/sso.schema.ts:19-28`). Keys outside the catalog are dropped (`sso.service.ts:101-112`).
- `erp_division` and `erp_position` may be null in the Ticketing schema (`nullish`, `sso.schema.ts:25-26`).
- `SsoSession` stores `sub`, `email`, `name`, `is_system`, `division`, `position`, and `permissions`, and ends with a reason `LOGOUT`, `BACKCHANNEL`, or `REUSE` (`apps/api/prisma/schema.prisma:78-105`). Session rows are deleted 30 days after the end (`docs/modules/auth/README.md` → BR9).
- `GET /api/app/me` returns the session identity (`apps/api/src/modules/application/me/me.service.ts:15-36`). The `role` claim of the access token is display text `<division>/<position>`, not a Ticketing role (`apps/api/src/modules/auth/auth.service.ts:29-30`).
- `requirePerm` and `requireAnyPerm` let an `is_system` account pass every check (`apps/api/src/middleware/permission.ts:12`, `:25`).
- The sidebar is a static tree. An item hides unless the user holds its `perm`. There is no role concept (`apps/web/src/components/layout/sidebar.config.ts:46-71`). The home page `/` is the greeting dashboard.
- ERP side (read only): every Role has one required Division, and each account has one Role. So every ERP account has exactly one division (`ERP-FLAMBOYAN/apps/api/prisma/schema.prisma:235`, `:244`, `:255`).
- ERP side: the ID token carries the division slug and the Jabatan slug only. It carries no division name, no division id, and no head (`apps/api/src/modules/oidc/token/token.service.ts:285-292`, `discovery.service.ts:19`).
- ERP side: a division is a tree (`parent_id`, `schema.prisma:201`). The claim holds the division of the account itself, not its parent.
- ERP side: an update of a division changes only `name` and `parent_id`, never the slug (`division.service.ts:205`). ERP hides a division only when it has no account (`division.service.ts:231`). The division `system` exists for `is_system` Jabatan (`division.service.ts:20`).
- ERP side: ERP sends a back-channel logout to each app on account suspend and on a Jabatan key change (`docs/modules/sso/README.md:234`, BR21 at `:292`).
- The ERP claim `app_permissions` holds only the keys of the audience app (`docs/modules/sso/README.md:289`, BR18). An account reaches Ticketing only when its Jabatan holds the access key `sso:ticketing:access` (BR6, `:278`).

### Reuse

- The SSO callback and `startSession` are the one place that sees every login. The person update belongs there (`sso.service.ts:101`).
- `requirePerm`, `hasPerm`, and `<Can>` gate the new screens. `filterSidebarItems` already filters by key.
- The ERP manifest generator (`bun run --cwd packages/shared manifest`) already writes the key file for ERP.

### Affected

- `auth/sso` (callback), `me` (identity), `packages/shared/src/rbac/*` (keys, levels, prerequisites, manifest, tests), `apps/web` sidebar and home page, and `docs/integration/ticketing-permissions.json`. ERP is not changed (D1).
- No other module calls the callback code path. The blast radius is the auth module and its tests. Callers were not listed with CodeGraph. [Likely]

### Not found

- Any person, department, or category table, route, or screen. No Requester, IT Staff, or IT Admin key. No role concept in the web app. No hard-coded organization or division slug.
- A division name or a head of department in the ID token.
- A seed mechanism: the repo has migrations only and no seed (`AGENTS.md` → Monorepo orientation). The initial categories must come from a migration or from startup code. Design decides.

### Practice

- Practice: `sub` is "a locally unique and never reassigned identifier within the Issuer for the End-User". Key a local person on `sub`, not on `email`. OpenID Connect Core 1.0 §2, <https://openid.net/specs/openid-connect-core-1_0.html> (read 2026-12-16). [Certain] §5.7 (claim stability) was not read in this session; the advice that other claims such as `email` can change comes from memory. [Likely]
- Practice: just-in-time provisioning updates the user profile only at sign-in. It gets no signal when a person leaves, so a departed person stays until someone removes it. SCIM covers deprovisioning. Auth0 Intro to IAM, <https://auth0.com/intro-to-iam/scim-provisioning-vs-just-in-time>; WorkOS guide, <https://workos.com/guide/scim-vs-jit>; Descope docs, <https://docs.descope.com/sso/jit-provisioning> (search results read 2026-12-16; pages not opened). [Likely]
- Practice: service desk tools give an approver an alternate or delegate. The alternate acts for the approver, and the record shows the name of the one who decided. The service desk can move a stalled approval to another person but does not approve for them. BMC Helix, <https://docs.bmc.com/docs/digitalworkplacebasic/2002/delegating-to-alternate-approvers-909618106.html>; ServiceNow community article on service-desk approver change, <https://www.servicenow.com/community/developer-articles/elevating-approval-approvers/ta-p/2324888> (search summaries read 2026-12-16; vendor practice, not a standard). [Likely]
- Practice: collect and keep personal data only as far as the stated purpose needs. UU 27/2022 Pasal 16 ayat (2) sets limited and specific purpose. Pasal 43 requires deletion when the data no longer serves the purpose. Source: <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022>. The article numbers come from a secondary summary (hukumonline) and not from the primary text. [Likely]
- Practice: deny by default and check access on the server at each request. OWASP Authorization Cheat Sheet, <https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html> (cited by `docs/modules/auth/README.md` and the ERP SSO README).
- Practice: FRM-IT-03 §IV, §VII, §XII, §XVI, §XVII and §XXII hold the company rules for this slice (`K` and `R` marks).

### Recommendation

1. Derive the role from the permission keys only, with the order IT Admin, IT Staff, Requester (FRM-IT-03 §XII).
2. Key the local person on ERP `sub` and update it in the SSO callback at each login (D1).
3. Create one department per ERP division slug (Q1 option 1, pending the answer), because the slug is stable and the only division data in the token.
4. Keep categories as data with an active flag from the start, so S8 adds only a screen. FRM-IT-03 §XIII lists `categories` with `is_active`.

### Weak points of the request

1. **The local directory goes stale.** D1 updates a person only at login. ERP ends the session of a suspended account by back-channel logout, but the logout token holds only `sub` or `sid`. A person who never logs in again stays in the IT Staff list, and S5 can assign a ticket to an absent person. Evidence: `sso.service.ts:101-112`; `docs/modules/sso/README.md:234`; the session row is deleted after 30 days (auth BR9); JIT practice above. See Q4.
2. **The division name is not in the token.** FRM-IT-03 §XVII shows department names in Pengaturan. The token has only a slug. Ticketing has no source for a name. Evidence: `token.service.ts:285-292`. See Q1.
3. **ERP divisions form a tree; FRM assumes a flat list.** A person of a sub-division carries the slug of the sub-division. One company department can span several ERP divisions, or one ERP division can be a department. Evidence: `schema.prisma:201` (ERP). This is D2. See Q1.
4. **The FRM fallback for a missing division is dead.** FRM-IT-03 §XII says the IT Admin fills the department of each user when SSO sends none. ERP always sends a slug (`schema.prisma:235`, ERP). This closes SA open issue 1 for the normal case. The Ticketing schema still accepts a null (`sso.schema.ts:25`), so the null case needs a rule.
5. **"IT team does not create tickets" is a department rule, but roles are keys.** FRM-IT-03 §IV (`K`) bases the Requester on the department. Ticketing knows no "IT division". An ERP admin can give the Requester key to an IT Jabatan. See Q5.
6. **`is_system` has no role.** An `is_system` account holds no Ticketing key and passes every `requirePerm` check (`permission.ts:12`). A role by key gives it no menu, and the same bypass would let it create tickets. See Q2.
7. **"Head must have logged in" leaves holes.** FRM-IT-03 §VII does not say that the head belongs to the department, or that head and backup differ. A head who moves to another ERP division keeps the seat. See Q3.
8. **FRM-IT-03 §XII says a session lasts 8 hours (`R`). Ticketing keeps 12 hours** (`docs/modules/auth/README.md` → BR6, plan D3). The conflict has low impact for S1. It is an open item for `ARC`, not a round-1 question.
9. **The slice carries four small features** (keys and menu, person directory, departments, categories). It fits the Full tier. No split is proposed. `feature-design` should keep them as separate feature folders.

## Actors and permissions

Key names are set in the design (`docs/product-context.md` → Authorization And Audit Boundary). Scope follows S05: a Requester reads nothing about other persons.

| Actor | Can | Permission key | Scope (S05) | Status |
|---|---|---|---|---|
| Requester | See the Requester home page and menu | Requester key (name in design) | own session | planned |
| IT Staff | See the IT Staff home page and menu | IT Staff key (name in design) | own session | planned |
| IT Admin | See the IT Admin home page and menu; read the person lists; edit departments | IT Admin key (name in design) | all departments | planned |
| ERP account with an `is_system` Jabatan | Passes every check; role rule pending Q2 | none (bypass) | pending Q2 | planned |
| ERP account without a Ticketing key | Nothing; gets 403 | none | none | planned |

A system position passes every permission check. Do not use it to show a 403 or a hidden control.

## Scope

In scope:
- The three keys in the catalog and the ERP manifest; the role from the keys; the menu and the home page per role.
- The local person directory, updated at each login (D1).
- Departments from the ERP division, with a head and a backup approver (F-27).
- The initial category list, fixed, with no settings screen.

Out of scope:
- Tickets, approval flow, and assignment (S2 to S5). The menu entries of those slices appear with their slice (assumption: see Open questions).
- Category settings screen (S8), holiday list (S8), and default targets (S5).
- A person edit screen. The IT Admin reads persons; ERP owns them.

## Business rules

One rule per row. "Pending Qn" means a round-1 question changes the rule.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Ticketing has three roles: Requester, IT Staff, and IT Admin. A person has a role when it holds the key of that role. | FRM-IT-03 §IV, §XII; `docs/product-context.md` | service + guard | planned |
| BR2 | A person with several role keys gets one role. The order is IT Admin, then IT Staff, then Requester. | FRM-IT-03 §XII; `docs/product-context.md` | service | planned |
| BR3 | A person with a valid ERP login but none of the three keys gets 403 with a help hint. The person sees no menu. | FRM-IT-03 §XXIII LG-04 | service + web guard | planned |
| BR4 | Each login that starts a session writes the person: name, email, ERP division, Jabatan, and permission keys. A second login updates the same person. | D1 (user, 2026-12-16), `docs/prd/README.md:96-98` | service | planned |
| BR5 | Ticketing identifies a person by the ERP `sub`. The email is not the identity. | FRM-IT-03 §XIII (`erp_user_id` unique); OIDC Core §2 | DB constraint | planned |
| BR6 | A person shows in the IT Staff list and in the employee list only after the first login. | D1; FRM-IT-03 §III, §XXIII TG-10 | service | planned |
| BR7 | The IT Staff list shows the persons that hold the IT Staff key at their last login. A person that lost the key is not in the list. | FRM-IT-03 §XXII (S3), TG-10; D1 | service | planned |
| BR8 | Each person belongs to the department of the ERP division of its last login. Pending Q1 (the mapping) and the open item "no division". | FRM-IT-03 §III item 4, §XII; D2 | service | pending Q1 |
| BR9 | A department has a head and a backup approver. The IT Admin sets both. A department without one of them is incomplete. | FRM-IT-03 §VII (Aturan persetujuan), §XVII | service | pending Q3 |
| BR10 | The head and the backup approver must be persons who logged in at least once. Candidates: pending Q3. | FRM-IT-03 §VII | service | pending Q3 |
| BR11 | Only the IT Admin reads and edits the departments and reads the person lists. | FRM-IT-03 §IV (Admin IT only for settings); UU 27/2022 Pasal 16 ayat (2) | requirePerm | planned |
| BR12 | The settings screen marks each incomplete department. | FRM-IT-03 §XVII (Pengaturan) | web | planned |
| BR13 | Five categories exist at the start, all active: Akun dan akses, Aplikasi, Jaringan, Perangkat kerja, Lainnya. | FRM-IT-03 §V | migration | planned |
| BR14 | S1 has no screen and no endpoint that changes a category. | `docs/prd/README.md` → S1 and S8 | scope | planned |
| BR15 | The menu and the home page follow the role. Requester: Tiket saya, Kalender IT. IT Staff: Antrean saya, Kalender IT. IT Admin: Penugasan tiket, Kalender IT, Dasbor IT, Pengaturan. | FRM-IT-03 §XVI | web | planned |
| BR16 | The IT Staff and the IT Admin have no "Tiket saya" entry and no way to create a ticket. | FRM-IT-03 §IV, §XVI (`K`) | web + service | planned |
| BR17 | The server checks the key on each request. A hidden menu entry is not access control. | OWASP Authorization Cheat Sheet; `AGENTS.md` (S01) | requirePerm | planned |
| BR18 | A change of keys in ERP reaches Ticketing at the next login. ERP ends the Ticketing sessions of the Jabatan when its keys change. | `docs/modules/sso/README.md:292` (BR21 ERP); `docs/modules/auth/README.md` → BR4 | ERP + service | planned |

## Acceptance criteria

QA scope: black box AC1 to AC24, white box BR1 to BR18 (QA report in `docs/qa/`). Rows that depend on a pending question are marked and may change.

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1 | Given account P1 holds only the Requester key, when P1 logs in, then P1 has the Requester role and sees the Requester home page. | home | QA black box (LG-01) |
| AC2 | BR1 | Given account S1 holds only the IT Staff key, when S1 logs in, then S1 has the IT Staff role and sees the IT Staff home page. | home | QA black box (LG-02) |
| AC3 | BR1 | Given account A1 holds only the IT Admin key, when A1 logs in, then A1 has the IT Admin role and sees the IT Admin home page with Pengaturan. | home | QA black box (LG-03) |
| AC4 | BR2 | Given an account holds all three keys, when it logs in, then its role is IT Admin. | home | service test |
| AC5 | BR2 | Given an account holds the Requester and the IT Staff keys, when it logs in, then its role is IT Staff and the menu has no "Tiket saya". | home | service test |
| AC6 | BR3 | Given account N2 has the ERP access key but none of the three keys, when N2 logs in, then Ticketing answers 403 with a help hint and shows no menu. | `/auth/...` error page | route test + QA black box (LG-04) |
| AC7 | BR4 | Given Dewi logged in on 1 Dec with division `gudang` and keys [Requester], and ERP moved her to `finance` on 10 Dec, when she logs in on 10 Dec, then one person record exists for her `sub` and its division is `finance`. | - | service test |
| AC8 | BR5 | Given a person logged in with email `a@x.id`, and ERP changed the email to `b@x.id` for the same `sub`, when the person logs in again, then the same record holds `b@x.id` and the count of records for that `sub` is 1. | - | service test |
| AC9 | BR6 | Given S3 holds the IT Staff key and never logged in, when A1 opens the IT Staff list, then S3 is not in it; after S3 logs in once, S3 is in it. | IT Staff list | QA black box (TG-10) |
| AC10 | BR7 | Given S1 is in the IT Staff list, and ERP removed the IT Staff key of S1, when S1 logs in again with the Requester key only, then S1 is not in the IT Staff list. | IT Staff list | service test |
| AC11 | BR8 | Given the ERP division `gudang` maps to department Gudang (example; the mapping waits for Q1), when a person with `erp_division` `gudang` logs in, then the person belongs to Gudang. | Pengaturan | service test |
| AC12 | BR9 | Given department Gudang, when A1 sets K1 as head and K2 as backup approver, then both are saved and Gudang shows as complete. | Pengaturan | route test + QA black box |
| AC13 | BR9, BR12 | Given department Gudang has a head and no backup approver, when A1 opens Pengaturan, then Gudang is marked incomplete. | Pengaturan | QA black box |
| AC14 | BR10 | Given person S3 never logged in, when A1 sends S3 as head of Gudang, then Ticketing rejects it with 422 and the head stays unchanged. | Pengaturan | route test |
| AC15 | BR11 | Given S1 holds the IT Staff key only, when S1 sends a department update, then the answer is 403 and the data does not change. | - | route test |
| AC16 | BR11 | Given P1 holds the Requester key only, when P1 requests the IT Staff list, then the answer is 403. Without a session the answer is 401. | - | route test |
| AC17 | BR13 | Given the migration ran on an empty database, when A1 reads the categories, then exactly 5 exist, all active, with the names of BR13. | - | migration test |
| AC18 | BR14 | Given A1 opens Pengaturan, then it shows Departemen and no Kategori section. | Pengaturan | QA black box |
| AC19 | BR15 | Given P1, S1, and A1 log in, when each opens the menu, then each sees only the entries of BR15 that exist in S1, and A1 sees Pengaturan. | menu | QA black box |
| AC20 | BR16 | Given S1 or A1 is logged in, then the menu has no "Tiket saya" and no create-ticket entry. | menu | QA black box (LG-02) |
| AC21 | BR17 | Given the web menu hides Pengaturan from P1, when P1 calls the department endpoint directly, then the answer is 403. | - | route test |
| AC22 | BR18 | Given S1 holds an open session, and ERP removes the IT Staff key from the Jabatan at 09:00, when S1 sends a request at 09:01, then the answer is 401 and the next login shows the new keys. | - | QA black box (needs ERP) |
| AC23 | BR2, BR3 | Given the three keys are named in the catalog, when the ERP manifest is built, then it lists the three keys and does not list `sso:ticketing:access`. | - | `sso-manifest.test.ts` |
| AC24 | BR4 | Given an account without any Ticketing key logs in for the first time, when the callback ends, then the response is 403 (AC6) and the person record follows the rule of Q4. | - | service test (pending Q4) |

## Abuse cases

Permissions and personal data are in scope, so AB1 and AB3 are mandatory.

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Self-escalation | A Requester sends a role, a key list, or a department in a request body or header. | Ticketing ignores the input. The role comes from the session only. | BR1, BR17 | route test | planned |
| AB2 | Cross-role endpoint call | An IT Staff or a Requester calls a department or person-list endpoint directly. | 403. The data does not change. | BR11, BR17 | route test | planned |
| AB3 | Directory scraping | A Requester pages through the person list to read names and emails. | 403. No person data in the answer. | BR11 | route test | planned |
| AB4 | Parallel first login | Two tabs finish the first login of the same `sub` at the same time. | One person record exists. Neither request gets a 500. | BR4, BR5 | service test (parallel) | planned |
| AB5 | Out-of-order login | Login A (older claims) ends after login B (newer claims) for the same `sub`. | The record keeps the claims of the newer session start, not the older one. | BR4 | service test | planned |
| AB6 | Parallel department edit | Two IT Admins set the head of the same department at the same time. | The stored head and backup are exactly one of the two submitted pairs. | BR9 | service test (parallel) | planned |
| AB7 | Stale head | The head of a department loses the Requester key or moves to another ERP division. | The rule of Q3 applies: the department shows as incomplete, or the screen warns. | BR9, BR10 | service test | pending Q3 |
| AB8 | Stale staff | A suspended IT Staff never logs in again. | The rule of Q4 applies: the person leaves the IT Staff list. | BR7 | service test | pending Q4 |

## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; `docs/prd/README.md` → S1 |
| C2 | Actors, permissions, scope | Partial | Roles and keys are clear (FRM-IT-03 §IV, §XII). The `is_system` role is open (Q2). The IT-division guard is open (Q5). |
| C3 | Scope and non-goals | Clear | `docs/prd/README.md` → S1 scope; D1 (user) |
| C4 | Rules and examples | Partial | BR8, BR9, BR10 wait for Q1 and Q3. Every other rule has an example. |
| C5 | Data, lifecycle, delete strategy | Partial | Person retention and stale persons wait for Q4. Delete strategy of a department is a design choice (D11). |
| C6 | States and transitions | N/A | S1 has no status and no transition. The ticket statuses start in S2. |
| C7 | UX flow and list mode | Partial | Menu and home page are in FRM-IT-03 §XVI. The list mode of the department list and the person list is not asked yet (round 2, `AGENTS.md` → Open decisions). |
| C8 | Edge, failure, and abuse cases | Partial | AB1 to AB8 exist. AB7 and AB8 wait for Q3 and Q4. |
| C9 | Integrations and background work | Clear | ERP claims and back-channel logout (`docs/modules/sso/README.md:234`, `:289`). No new queue, no Sheets, no S3. |
| C10 | Non-functional, privacy, compliance | Partial | Personal data (name, email) is kept in a local table. Retention waits for Q4 (UU 27/2022 Pasal 16 ayat (2), Pasal 43). |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected. A new wire contract and new keys follow in design (H06). |
| C12 | Terminology | Partial | "Department", "head of department", "backup approver", and "person" are not in the vocabulary of `docs/product-context.md`. Design proposes them for approval. |
| C13 | Completion signal | Partial | AC1 to AC24 cover BR1 to BR18. Rows that depend on Q1 to Q5 can change. |

## Clarifications

## Ready

## Open questions

Questions (round 1). The recommended option is first. Reply with a number, "default", or free text.

**Q1 — Actors and data: Bagaimana Ticketing memetakan satu ERP division ke satu department (keputusan D2)?**
Kenapa penting: Jawaban ini menentukan siapa yang membuat department, siapa yang memberi nama, dan apakah persetujuan (S4) jalan sejak login pertama.
1. Satu department per slug `erp_division`, dibuat otomatis saat login pertama orang dengan slug itu (rekomendasi). Admin IT memberi nama tampilan, kepala, dan penyetuju pengganti. Sebelum diberi nama, layar menampilkan slug — token hanya membawa slug, tanpa nama (`token.service.ts:285-292`), dan slug tidak pernah berubah di ERP (`division.service.ts:205`). [kode ERP dan Ticketing; tanpa sumber luar]
2. Admin IT membuat department dengan tangan dan menautkan satu atau lebih slug ke department itu — Satu department bisa mencakup beberapa sub-divisi ERP (divisi ERP berbentuk pohon, `schema.prisma:201` di ERP). Orang dengan slug yang belum ditautkan tidak punya department sampai Admin IT menautkannya.
3. Seperti opsi 1, ditambah Admin IT dapat menggabungkan beberapa slug ke satu department — Mencakup kedua kebutuhan, tetapi layar Pengaturan dan slice S1 menjadi lebih besar.

**Q2 — Actors: Peran apa yang dipakai Ticketing untuk akun ERP `is_system` yang tidak memegang satu pun dari tiga key?**
Kenapa penting: `requirePerm` meloloskan akun `is_system` di setiap pemeriksaan (`permission.ts:12`), jadi tanpa aturan akun itu bisa membuat tiket (tim IT tidak boleh, `K`) atau tidak melihat menu sama sekali.
1. Perlakukan sebagai IT Admin untuk peran, menu, dan halaman awal; akun itu tidak menjadi Pemohon (rekomendasi) — Akun sistem mengelola seluruh aplikasi (`docs/modules/auth/README.md` → Actors) dan hanya IT Admin yang punya Pengaturan. Tim IT tidak membuat tiket (FRM-IT-03 §IV, `K`). S2 harus menambah larangan buat tiket secara eksplisit, karena bypass tetap berlaku. [Kemungkinan Besar]
2. Tanpa peran: 403 seperti N1, kecuali layar fondasi (Integrasi API, Log Aktivitas) — Paling ketat, tetapi akun sistem tidak bisa mengatur department sebelum admin ERP memberi key IT Admin.
3. IT Admin, dan boleh juga membuat tiket sebagai Pemohon — Paling longgar. Melanggar aturan "tim IT tidak membuat tiket" jika akun itu orang IT.

**Q3 — Rules: Siapa yang boleh menjadi kepala department atau penyetuju pengganti, dan apa yang terjadi jika orang itu tidak lagi memenuhi syarat?**
Kenapa penting: S4 mengirim persetujuan ke dua orang ini; pilihan yang salah mengirim persetujuan ke orang department lain atau ke orang yang sudah pindah.
1. Hanya orang yang divisi login terakhirnya terpetakan ke department itu dan memegang key Pemohon; kepala dan penyetuju pengganti harus dua orang berbeda. Jika orang itu pindah divisi atau kehilangan key, layar menandai department "belum lengkap" dan S4 menganggap kursinya kosong (rekomendasi) — FRM-IT-03 §IV: penyetuju adalah kepala department pemohon dan "Pemohon tidak boleh menyetujui tiketnya sendiri" (§VII); kepala tetap dapat membuat tiket sebagai pemohon, jadi ia memegang key Pemohon. [FRM-IT-03 §IV, §VII; pembatasan "department sama" adalah inferensi]
2. Siapa saja yang pernah login, dari department mana pun — Pembacaan harfiah FRM-IT-03 §VII ("harus pernah masuk"). Memungkinkan direktur menggantikan, tetapi kepala yang pindah divisi tetap menjadi kepala.
3. Seperti opsi 1, tetapi layar hanya memberi peringatan dan tidak menandai "belum lengkap" — Kursi tetap terisi sampai Admin IT mengubahnya; persetujuan bisa menuju orang yang sudah tidak berhak.

**Q4 — Data and privacy: Berapa lama seorang person tetap muncul di daftar Staf IT dan pilihan kepala setelah akses ERP-nya berakhir?**
Kenapa penting: Direktori hanya diperbarui saat login (D1). Staf yang berhenti dan tidak login lagi tetap muncul, sehingga S5 bisa menugaskan tiket ke orang yang tidak ada. Nama dan email adalah data pribadi (UU 27/2022 Pasal 16 ayat (2), Pasal 43).
1. Simpan baris person selama tiket masih bisa menunjuknya. Tandai "akses berakhir" saat ERP mengakhiri sesinya lewat back-channel logout; sembunyikan orang bertanda itu dari daftar Staf IT dan pilihan kepala sampai login berikutnya menghapus tanda (rekomendasi) — ERP mengirim back-channel logout saat akun disuspend dan saat key Jabatan berubah (`docs/modules/sso/README.md:234`, `:292`). Baris sesi dihapus 30 hari setelah berakhir (auth BR9), jadi tanda harus tersimpan di person. Batas retensi data pribadi belum ada sumber hukum yang dibaca penuh. [Kemungkinan Besar]
2. Tampilkan semua orang sampai Admin IT menghapusnya dengan tangan — Butuh layar person. Staf yang berhenti tetap bisa dipilih sampai ada yang membersihkan.
3. Sembunyikan orang yang tidak login selama N hari — N adalah angka tebakan [Menebak]; staf yang cuti panjang ikut hilang dari daftar.

**Q5 — Actors: Apakah Ticketing harus menolak pembuatan tiket oleh orang yang ERP division-nya adalah divisi IT?**
Kenapa penting: Aturan `K` "tim IT tidak membuat tiket" berbasis department, sedangkan peran Ticketing berbasis key. Tanpa aturan, admin ERP yang memberi key Pemohon ke Jabatan IT membuat staf IT bisa membuat tiket.
1. Tidak ada pemeriksaan divisi: peran hanya dari key dan urutan BR2; admin ERP tidak boleh memberi key Pemohon ke Jabatan IT (rekomendasi) — Paling sederhana; ERP tetap satu-satunya pemilik izin (`docs/product-context.md` → Relation To ERP). Key IT Staff dan IT Admin sudah mengalahkan key Pemohon. Celahnya: orang divisi IT dengan key Pemohon saja bisa membuat tiket. [FRM-IT-03 §IV, §XII]
2. Admin IT menandai satu department sebagai "department IT"; orang di department itu tidak bisa membuat tiket walau memegang key Pemohon — Menutup celah; butuh satu penanda di data S1 dan satu aturan di S2. Salah menandai department membuka atau menutup akses.

### Other open items (not round 1)

- **Menu entries before their slice.** Assumption [Menebak]: an entry shows only when its screen exists, so S1 shows Pengaturan to the IT Admin and the home page per role. Source: none; ask in round 2 if needed.
- **A person with no division** (null `erp_division`). Assumption [Menebak]: the person has no department and the IT Admin sees "tanpa department". Round 2.
- **Does an IT Admin with the IT Staff key too appear in the IT Staff list?** FRM-IT-03 §XXII does not say. Decide in S5.
- **List loading mode** of the department list and the person list (D10, `AGENTS.md` → Open decisions). Round 2.
- **Session length.** FRM-IT-03 §XII says 8 hours (`R`); Ticketing keeps 12 hours. Owner: `ARC`.

# Department

Status: planned (no plan yet; `feature-plan` writes `docs/plans/2026-12-16-ticket-roles-department.md`)
Owner modules: backend `apps/api/src/modules/application/department/`, contract `packages/shared/src/department/`, frontend `apps/web/src/features/department/` (names provisional until `feature-design`)
Base path: `/api/app/departments` (provisional)
Plans: none yet. Slice S1 of `docs/prd/README.md` → Delivery slices (milestone `ticket-roles-department`)

## Purpose

Ticketing has no role, no person list, and no department yet. Slice S1 adds the Requester, IT
Staff, and IT Admin roles, two approval keys, the local person directory, the departments, and the
initial categories. Every later slice (S2 to S12) needs these data.

## Problem and impact

- **Problem.** After an ERP login, Ticketing knows only a session snapshot (`SsoSession`). It has no role, no person that other
  records can point to, no department, no approver rule, and no category. The session rows are deleted 30 days after the session ends, so they cannot serve as a directory.
- **Who has it.** The IT Admin cannot choose an IT Staff. The Requester has no home page. S4 cannot find the approver of a ticket. The teams of S2 to S6 cannot start.
- **Outcome.**
  1. A person who logs in lands on the home page of the role that their keys give.
  2. Ticketing knows each person after the first login (D1, user decision 2026-12-16).
  3. The IT Admin sees one department per ERP division and sets its display name.
  4. The ERP admin gives an approve key and a backup-approve key to the Roles of the department heads. Ticketing finds the approver of a ticket from those keys.
  5. The five initial categories exist.
- **Success signal.** The test accounts behave as FRM-IT-03 §XXII and LG-01 to LG-04 describe: P1 (Requester), S1 (IT Staff), A1 (IT Admin), N1 (no key, 403). S3 shows in the IT Staff list only after the first login (TG-10). K1 (head) and K2 (backup approver) are found as approver candidates of a P1 ticket through their keys.
- **Non-goals.** Tickets, the approval flow, and assignment (S2 to S5). Category settings screen (S8). Approver as one of the three roles. Organization isolation between deployments (open decision S09). Any change in ERP. Local login. Email or WhatsApp notification. A head or backup setting inside Ticketing.
- **Affected modules and data.** `auth` (the callback writes the person), `me` (session identity gets the role), the permission catalog and the ERP manifest in `packages/shared/src/rbac/`, the sidebar and the home page in `apps/web`, and new data for persons, departments, and categories. Details: `Codebase findings`.

## Codebase findings

CodeGraph was not used: `/Users/mandalika/Documents/Mandalika/ticketing` has no `.codegraph/` index, so `codegraph explore` answered "not available". Findings come from text search and file reads. [Certain]

### Exists

- The catalog holds four foundation keys only: `ticketing:activity-log:*` and `ticketing:integration:*`. No Requester, IT Staff, IT Admin, or approval key exists (`packages/shared/src/rbac/permissions.ts:1-9`).
- The ERP manifest is built from the catalog, the levels, and the prerequisites (`packages/shared/src/rbac/sso-manifest.ts`, `permission-levels.ts`, `permission-dependencies.ts`). A new key needs a line in both data files. The manifest has a `depends_on` list per key. The file never lists `sso:ticketing:access` (ADR 0011 item 2).
- The SSO callback reads these claims: `sub`, `sid`, `email`, `name`, `erp_is_system`, `erp_division`, `erp_position`, `app_permissions` (`apps/api/src/modules/auth/sso/sso.schema.ts:19-28`). Keys outside the catalog are dropped (`sso.service.ts:101-112`). A new catalog key therefore reaches Ticketing only after the ERP admin uploads the manifest and gives the key to a Jabatan.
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
- ERP side: the claim `app_permissions` holds only the keys of the audience app (`docs/modules/sso/README.md:289`, BR18). An account reaches Ticketing only when its Jabatan holds the access key `sso:ticketing:access` (BR6, `:278`). ERP validates the dependencies of a manifest (BR24, `:296`).

### Reuse

- The SSO callback and `startSession` are the one place that sees every login. The person update belongs there (`sso.service.ts:101`).
- `requirePerm`, `hasPerm`, and `<Can>` gate the new screens. `filterSidebarItems` already filters by key.
- The ERP manifest generator (`bun run --cwd packages/shared manifest`) already writes the key file for ERP.
- The key prerequisites in `permission-dependencies.ts` can tie an approval key to the Requester key (see Q6).

### Affected

- `auth/sso` (callback and back-channel logout), `me` (identity), `packages/shared/src/rbac/*` (five new keys, levels, prerequisites, manifest, tests), `apps/web` sidebar and home page, and `docs/integration/ticketing-permissions.json`. ERP is not changed (D1).
- No other module calls the callback code path. The blast radius is the auth module and its tests. Callers were not listed with CodeGraph. [Likely]

### Not found

- Any person, department, or category table, route, or screen. No Requester, IT Staff, IT Admin, or approval key. No role concept in the web app. No hard-coded organization or division slug.
- A division name or a head of department in the ID token. ERP Jabatan has `rank` and `is_cross_division` but no head marker (`ERP-FLAMBOYAN/apps/api/prisma/schema.prisma:215-229`). A permission key is the only way to say "head" without an ERP change.
- A seed mechanism: the repo has migrations only and no seed (`AGENTS.md` → Monorepo orientation). The initial categories must come from a migration or from startup code. Design decides.

### Practice

- Practice: `sub` is "a locally unique and never reassigned identifier within the Issuer for the End-User". Key a local person on `sub`, not on `email`. OpenID Connect Core 1.0 §2, <https://openid.net/specs/openid-connect-core-1_0.html> (read 2026-12-16). [Certain] §5.7 (claim stability) was not read in this session; the advice that other claims such as `email` can change comes from memory. [Likely]
- Practice: just-in-time provisioning updates the user profile only at sign-in. It gets no signal when a person leaves, so a departed person stays until someone removes it. SCIM covers deprovisioning. Auth0 Intro to IAM, <https://auth0.com/intro-to-iam/scim-provisioning-vs-just-in-time>; WorkOS guide, <https://workos.com/guide/scim-vs-jit>; Descope docs, <https://docs.descope.com/sso/jit-provisioning> (search results read 2026-12-16; pages not opened). [Likely]
- Practice: service desk tools give an approver an alternate or delegate. The alternate acts for the approver, and the record shows the name of the one who decided. The service desk can move a stalled approval to another person but does not approve for them. BMC Helix, <https://docs.bmc.com/docs/digitalworkplacebasic/2002/delegating-to-alternate-approvers-909618106.html>; ServiceNow community article on service-desk approver change, <https://www.servicenow.com/community/developer-articles/elevating-approval-approvers/ta-p/2324888> (search summaries read 2026-12-16; vendor practice, not a standard). [Likely]
- Practice: collect and keep personal data only as far as the stated purpose needs. UU 27/2022 Pasal 16 ayat (2) sets limited and specific purpose. Pasal 43 requires deletion when the data no longer serves the purpose. Source: <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022>. The article numbers come from a secondary summary (hukumonline) and not from the primary text. [Likely]
- Practice: deny by default and check access on the server at each request. OWASP Authorization Cheat Sheet, <https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html> (cited by `docs/modules/auth/README.md` and the ERP SSO README).
- Practice: FRM-IT-03 §IV, §VII, §XII, §XVI, §XVII and §XXII hold the company rules for this slice (`K` and `R` marks).

### Recommendation (after round 1)

1. Derive the role from the role keys only, with the order IT Admin, IT Staff, Requester (FRM-IT-03 §XII). The approval keys do not join the order.
2. Key the local person on ERP `sub` and update it in the SSO callback at each login (D1).
3. Create one department per ERP division slug at the first login of a person with that slug (user, Q1).
4. Find the approver from the approve key and the division of the requester (user, Q3). Ticketing stores no head and no backup.
5. Keep categories as data with an active flag from the start, so S8 adds only a screen. FRM-IT-03 §XIII lists `categories` with `is_active`.

### Weak points of the request

Open or new after the round-1 answers:

1. **The approval keys deviate from an FRM `R` rule and from `docs/product-context.md`.** See "Deviation from FRM-IT-03". Product-context says the approver is "not a role: a person is an approver through the approval record". The new rule makes the approver a key holder. `ARC` must change product-context in design.
2. **A wrong grant in ERP sends approval to the wrong person.** Ticketing cannot check that a key holder is a real head. ERP has no head marker (`schema.prisma:215-229`, ERP). The trust moves to the ERP admin. See AB11.
3. **The `is_system` bypass reaches the approve action.** `requirePerm` lets an `is_system` account pass the approve-key check even when it is not a candidate (`permission.ts:12`). S4 must check candidacy, not only the key. See AB9.
4. **Same division means the exact slug.** A requester of a sub-division is approved only by holders of the same slug, not by the head of the parent division (ERP divisions are a tree, `schema.prisma:201`). The ERP admin must give the approve key to a Role of each division that has requesters (ASSUMPTION A4).
5. **An approval key without the Requester key.** A head with the approve key but no Requester key holds no role key, so BR3 gives 403 and the head cannot approve. See Q6.
6. **A person without a division.** The Ticketing schema accepts a null `erp_division` (`sso.schema.ts:25`). The approver lookup then finds nobody. See Q7.
7. **A first login without any key writes personal data for a person who gets no role.** See Q8.
8. **FRM-IT-03 §XII says a session lasts 8 hours (`R`). Ticketing keeps 12 hours** (`docs/modules/auth/README.md` → BR6, plan D3). The conflict has low impact for S1 (ASSUMPTION A2, owner `ARC`).
9. **The slice carries five small features** (keys and menu, person directory, departments, approver lookup, categories). It fits the Full tier. No split is proposed. `feature-design` should keep them as separate feature folders.

Resolved by round 1: the stale directory (Q4, BR18), the missing division name (Q1, BR9), the tree of divisions and the dead FRM fallback (Q1, BR8, BR10), the `is_system` role (Q2, BR19), the IT-division gap (Q5, BR20), and the head rules of FRM §VII (Q3, BR13 to BR17).

## Deviation from FRM-IT-03

| FRM-IT-03 text | Mark | Decision of the user (2026-12-16, round 1, Q3) |
|---|---|---|
| Line 523: "Penyetuju adalah kepala departemen pemohon" | `K` | Holds. The holder of the approve key is the head. |
| Lines 524-525: "Admin IT mengisi daftar departemen di menu Pengaturan: kepala departemen dan penyetuju pengganti. Daftar ini diperlukan karena versi pertama tidak mengambil data lain dari ERP" | `R` | Replaced. Ticketing has no head or backup setting. ERP gives two permission keys to the Roles of the head and of the backup approver. |
| Line 526: "Kepala departemen dan penyetuju pengganti harus pernah masuk ke Ticketing agar dapat dipilih" | none | Holds in effect: a person is known only after the first login (BR6), and the lookup uses the keys of the last login. |
| Lines 527-529: the requester cannot approve own ticket; backup approver for a head; IT Admin picks another approver when nobody is set | `R` | Hold (BR15, BR16). |

The line numbers are those of `/tmp/ticket-roles-department/frm-it-03.txt`, the text of FRM-IT-03 §VII (Aturan persetujuan).

## Actors and permissions

Key names are set by `ARC` in the design. The table describes each key by meaning. Scope follows S05: a Requester reads nothing about other persons.

| Actor | Can | Permission key | Scope (S05) | Status |
|---|---|---|---|---|
| Requester | See the Requester home page and menu | Requester key | own session | planned |
| IT Staff | See the IT Staff home page and menu | IT Staff key | own session | planned |
| IT Admin | See the IT Admin home page and menu; read the person lists; set the display name of a department | IT Admin key | all departments | planned |
| Department head (approver) | Is a candidate approver of the tickets of the same ERP division (the approval flow is S4) | Approve key | own ERP division | planned |
| Backup approver | Is a candidate approver when the requester holds the approve key | Backup-approve key | own ERP division | planned |
| ERP account with an `is_system` Jabatan and no Ticketing key | Gets the IT Admin role, menu, and home page. Never acts as a Requester | none (bypass) | all departments | planned |
| ERP account without a Ticketing key | Nothing; gets 403 | none | none | planned |

The approve key and the backup-approve key are not roles. They do not change the role order. A system position passes every permission check. Do not use it to show a 403 or a hidden control.

## Scope

In scope:
- Five keys in the catalog and the ERP manifest: the three role keys, the approve key, and the backup-approve key.
- The role from the keys; the menu and the home page per role.
- The local person directory, updated at each login (D1), with the "akses berakhir" mark.
- Departments created from the ERP division, with a display name that the IT Admin sets.
- The approver lookup rule (the candidates of a ticket), as a rule that S4 uses.
- The initial category list, fixed, with no settings screen.

Out of scope:
- Tickets, the approval flow (approve, reject, the first decision wins), and assignment (S2 to S5). The menu entries of those slices appear with their slice (Q10).
- The block on ticket creation for an `is_system` account (S2).
- Category settings screen (S8), holiday list (S8), and default targets (S5).
- A person edit screen and a head or backup setting. ERP owns persons and the keys.

## Business rules

One rule per row. "Pending Qn" means a round-2 question can change the rule.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Ticketing has three roles: Requester, IT Staff, and IT Admin. A person has a role when it holds the key of that role. | FRM-IT-03 §IV, §XII; `docs/product-context.md` | service + guard | planned |
| BR2 | A person with several role keys gets one role. The order is IT Admin, then IT Staff, then Requester. The approval keys are not in the order. | FRM-IT-03 §XII; `docs/product-context.md`; user Q3e | service | planned |
| BR3 | A person with a valid ERP login but none of the three role keys gets 403 with a help hint. The person sees no menu. The exception is BR19. Whether an approval key alone counts as a role key waits for Q6. | FRM-IT-03 §XXIII LG-04 | service + web guard | planned (pending Q6) |
| BR4 | Each login that starts a session writes the person: name, email, ERP division, Jabatan, and permission keys. A second login updates the same person. Whether a first login without any Ticketing key creates a person waits for Q8. | D1 (user, 2026-12-16), `docs/prd/README.md:96-98` | service | planned (pending Q8) |
| BR5 | Ticketing identifies a person by the ERP `sub`. The email is not the identity. | FRM-IT-03 §XIII (`erp_user_id` unique); OIDC Core §2 | DB constraint | planned |
| BR6 | A person shows in the IT Staff list and in the employee list only after the first login. | D1; FRM-IT-03 §III, §XXIII TG-10 | service | planned |
| BR7 | The IT Staff list shows the persons that hold the IT Staff key at their last login and are not marked "akses berakhir". | FRM-IT-03 §XXII (S3), TG-10; D1; user Q4 | service | planned |
| BR8 | Ticketing creates one department for each ERP division slug. It creates the department at the first login of a person with a slug that has no department. | user Q1 (2026-12-16) | service + DB constraint | planned |
| BR9 | The IT Admin sets the display name of a department. Until a name is set, screens show the slug. The name cannot be empty. | user Q1 | service | planned |
| BR10 | Each person belongs to the department of the slug of its last login. | user Q1; FRM-IT-03 §III item 4 | service | planned |
| BR11 | The catalog and the ERP manifest hold two approval keys: an approve key and a backup-approve key. The ERP admin gives them to the Role (division and Jabatan) of the department head and of the backup approver. | user Q3a, Q3f | shared catalog | planned |
| BR12 | The approval keys do not make a role. A person that holds an approval key and a role key keeps the role of the role order. | user Q3e; `docs/product-context.md` | service | planned |
| BR13 | Ticketing has no head setting and no backup-approver setting. The holder of the approve key is the head. | user Q3d; FRM-IT-03 line 523 (`K`) | scope | planned |
| BR14 | The approver candidates of a ticket are the persons whose last-login division equals the division of the requester, who hold the approve key, and who are not marked "akses berakhir". | user Q3b, Q4 | service (lookup) | planned |
| BR15 | When the requester holds the approve key, the candidates are the holders of the backup-approve key in the same division who are not marked. The requester is never a candidate of own ticket. | user Q3b; FRM-IT-03 lines 527-528 (`R`) | service (lookup) | planned |
| BR16 | When no person qualifies, the lookup returns no candidate and no error. The IT Admin then picks another approver on the ticket (F-09). | user Q3b; FRM-IT-03 line 529 (`R`) | service (lookup); S4 | planned |
| BR17 | When several persons hold the key in one division, every holder is a candidate and sees the ticket. The first approve or reject wins. The others see the result. One approval level only. | user Q3c; FRM-IT-03 line 523 (`R`, one level) | S4; the lookup in S1 | planned |
| BR18 | Ticketing keeps the person while a ticket points to it. When ERP ends the session of a person by back-channel logout, Ticketing marks the person "akses berakhir". The mark hides the person from the IT Staff list and from the approver lookup. The next login clears the mark. Old tickets keep the name. | user Q4; `docs/modules/sso/README.md:234` | service | planned |
| BR19 | An ERP account with `is_system` and no Ticketing key gets the IT Admin role, menu, and home page. It never acts as a Requester. S2 adds an explicit block on ticket creation, because the `requirePerm` bypass stays. | user Q2 | service + web | planned |
| BR20 | Ticketing makes no check on the ERP division when it gives a role. The role comes from the keys and the role order only. The ERP admin must not give the Requester key to an IT Jabatan. | user Q5 | operational rule for the ERP admin | planned |
| BR21 | Only the IT Admin reads the person lists and edits the display name of a department. | FRM-IT-03 §IV (Admin IT only for settings); UU 27/2022 Pasal 16 ayat (2) | requirePerm | planned |
| BR22 | Five categories exist at the start, all active: Akun dan akses, Aplikasi, Jaringan, Perangkat kerja, Lainnya. | FRM-IT-03 §V | migration | planned |
| BR23 | S1 has no screen and no endpoint that changes a category. | `docs/prd/README.md` → S1 and S8 | scope | planned |
| BR24 | The menu and the home page follow the role. Requester: Tiket saya, Kalender IT. IT Staff: Antrean saya, Kalender IT. IT Admin: Penugasan tiket, Kalender IT, Dasbor IT, Pengaturan. Which entries show in S1 waits for Q10. | FRM-IT-03 §XVI | web | planned (pending Q10) |
| BR25 | The IT Staff and the IT Admin have no "Tiket saya" entry and no way to create a ticket. | FRM-IT-03 §IV, §XVI (`K`) | web + service | planned |
| BR26 | The server checks the key on each request. A hidden menu entry is not access control. | OWASP Authorization Cheat Sheet; `AGENTS.md` (S01) | requirePerm | planned |
| BR27 | A change of keys in ERP reaches Ticketing at the next login. ERP ends the Ticketing sessions of the Jabatan when its keys change. | `docs/modules/sso/README.md:292` (BR21 ERP); `docs/modules/auth/README.md` → BR4 | ERP + service | planned |

## Acceptance criteria

QA scope: black box AC1 to AC40, white box BR1 to BR27 (QA report in `docs/qa/`). Rows marked "pending" can change after round 2.

Example persons: Rina (Requester, division `gudang`), Budi (approve key, `gudang`), Sari (backup-approve key, `gudang`), Joko (approve key, `finance`), Dewi (Requester).

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1 | Given account P1 holds only the Requester key, when P1 logs in, then P1 has the Requester role and sees the Requester home page. | home | QA black box (LG-01) |
| AC2 | BR1 | Given account S1 holds only the IT Staff key, when S1 logs in, then S1 has the IT Staff role and sees the IT Staff home page. | home | QA black box (LG-02) |
| AC3 | BR1 | Given account A1 holds only the IT Admin key, when A1 logs in, then A1 has the IT Admin role and sees the IT Admin home page with Pengaturan. | home | QA black box (LG-03) |
| AC4 | BR2 | Given an account holds the three role keys, when it logs in, then its role is IT Admin. | home | service test |
| AC5 | BR2 | Given an account holds the Requester key and the IT Staff key, when it logs in, then its role is IT Staff and the menu has no "Tiket saya". | home | service test |
| AC6 | BR3 | Given account N2 has the ERP access key but no Ticketing key and is not `is_system`, when N2 logs in, then Ticketing answers 403 with a help hint and shows no menu. | error page | route test + QA black box (LG-04) |
| AC7 | BR3 | Given account Y holds only the approve key (no role key), when Y logs in, then Ticketing answers 403 (default of Q6 option 2; with option 1 ERP cannot give that key alone). | error page | service test (pending Q6) |
| AC8 | BR4 | Given Dewi logged in on 1 Dec with division `gudang` and the Requester key, and ERP moved her to `finance` on 10 Dec, when she logs in on 10 Dec, then one person record exists for her `sub` and its division is `finance`. | - | service test |
| AC9 | BR5 | Given a person logged in with email `a@x.id`, and ERP changed the email to `b@x.id` for the same `sub`, when the person logs in again, then the same record holds `b@x.id` and the count of records for that `sub` is 1. | - | service test |
| AC10 | BR6 | Given S3 holds the IT Staff key and never logged in, when A1 opens the IT Staff list, then S3 is not in it; after S3 logs in once, S3 is in it. | IT Staff list | QA black box (TG-10) |
| AC11 | BR7 | Given S1 is in the IT Staff list, and ERP removed the IT Staff key of S1, when S1 logs in again with the Requester key only, then S1 is not in the IT Staff list. | IT Staff list | service test |
| AC12 | BR8 | Given no department exists, when Rina (`gudang`), Dani (`gudang`), and Tono (`finance`) log in one after another, then 2 departments exist, with the slugs `gudang` and `finance`. | Pengaturan | service test |
| AC13 | BR9 | Given the department `gudang` has no name, when A1 opens Pengaturan, then the row shows `gudang`; after A1 sets the name "Gudang", every screen shows "Gudang" and `finance` still shows `finance`. | Pengaturan | route test + QA black box |
| AC14 | BR9 | Given the department `gudang`, when A1 sends an empty name, then Ticketing answers 422 and the name does not change. | Pengaturan | route test |
| AC15 | BR10 | Given Dewi logged in on 10 Dec with division `finance` (AC8), when A1 opens the person list, then Dewi belongs to the department `finance`. | person list | service test |
| AC16 | BR11 | Given the catalog holds the 4 foundation keys and the 5 new keys, when the ERP manifest is built, then it lists 9 keys, including the approve key and the backup-approve key, and it does not list `sso:ticketing:access`. | - | `sso-manifest.test.ts` |
| AC17 | BR12 | Given Budi holds the Requester key and the approve key, when Budi logs in, then Budi has the Requester role and sees the Requester home page. | home | service test |
| AC18 | BR13 | Given A1 opens Pengaturan, then the department rows have no head field and no backup field, and no endpoint sets them. | Pengaturan | QA black box |
| AC19 | BR14 | Given Rina (`gudang`) is the requester, Budi (`gudang`) and Sari (`gudang`, backup key only) and Joko (`finance`) all logged in, when the lookup runs for Rina, then the candidates are Budi only (1 candidate). | - | service test |
| AC20 | BR14 | Given AC19, and Budi is marked "akses berakhir", when the lookup runs for Rina, then there are 0 candidates. | - | service test |
| AC21 | BR14 | Given AC19, and Budi logged in again with division `finance`, when the lookup runs for Rina, then there are 0 candidates: the holders of the approve key are Budi and Joko, both in `finance`. | - | service test |
| AC22 | BR15 | Given Budi (`gudang`) is the requester, and Sari holds the backup-approve key in `gudang`, when the lookup runs for Budi, then the candidates are Sari only (1 candidate) and Budi is not a candidate. | - | service test |
| AC23 | BR15 | Given AC22, and Sari is marked "akses berakhir", when the lookup runs for Budi, then there are 0 candidates, and Budi is still not returned. | - | service test |
| AC24 | BR16 | Given the lookup returns 0 candidates, when S4 asks for the approver of the ticket, then the answer is an empty list with no error, and the IT Admin can pick another approver (S4). | - | service test |
| AC25 | BR17 | Given Budi and a second holder Joko2 both hold the approve key in `gudang`, when the lookup runs for Rina, then the candidates are Budi and Joko2 (2 candidates). | - | service test |
| AC26 | BR17 | Given AC25, and Budi approves at 10:00:00, when Joko2 rejects at 10:00:05, then Ticketing refuses the reject with 409 and shows the result "approved by Budi". | ticket detail (S4) | S4 route test |
| AC27 | BR18 | Given Sari is in the approver lookup and the IT Staff list data, when ERP ends her session by back-channel logout, then Sari is marked "akses berakhir" and is in neither the IT Staff list nor the lookup. | IT Staff list | service test |
| AC28 | BR18 | Given Sari is marked "akses berakhir" and a ticket points to her, when anyone opens the ticket, then the ticket still shows her name. | ticket detail (S2) | service test |
| AC29 | BR18 | Given Sari is marked "akses berakhir", when Sari logs in again with her keys, then the mark is cleared and she is back in the lookup. | - | service test |
| AC30 | BR19 | Given account Z has `is_system` and no Ticketing key, when Z logs in, then Z has the IT Admin role and sees the IT Admin home page with Pengaturan. | home | service test |
| AC31 | BR19, BR25 | Given account Z of AC30, then the menu has no "Tiket saya" and no create-ticket entry. | menu | QA black box |
| AC32 | BR20 | Given Fira holds only the Requester key and her division is `it`, when Fira logs in, then Fira has the Requester role: Ticketing makes no division check. | home | service test |
| AC33 | BR21 | Given S1 holds the IT Staff key only, when S1 sends a department name update, then the answer is 403. Given P1 requests the IT Staff list, the answer is 403; without a session it is 401. | - | route test |
| AC34 | BR22 | Given the migration ran on an empty database, when A1 reads the categories, then exactly 5 exist, all active, with the names of BR22. | - | migration test |
| AC35 | BR23 | Given A1 opens Pengaturan, then it shows Departemen and no Kategori section. | Pengaturan | QA black box |
| AC36 | BR24 | Given P1, S1, and A1 log in, when each opens the menu, then each sees only the entries of BR24 that exist in S1, and A1 sees Pengaturan. | menu | QA black box (pending Q10) |
| AC37 | BR25 | Given S1 or A1 is logged in, then the menu has no "Tiket saya" and no create-ticket entry. | menu | QA black box (LG-02) |
| AC38 | BR26 | Given the web menu hides Pengaturan from P1, when P1 calls the department endpoint directly, then the answer is 403. | - | route test |
| AC39 | BR27 | Given S1 holds an open session, and ERP removes the IT Staff key from the Jabatan at 09:00, when S1 sends a request at 09:01, then the answer is 401 and the next login shows the new keys. | - | QA black box (needs ERP) |
| AC40 | BR4 | Given an account without any Ticketing key logs in for the first time, when the callback ends, then the answer is 403 (AC6) and no person record exists (default of Q8 option 1). | - | service test (pending Q8) |

## Abuse cases

Permissions and personal data are in scope, so AB1 and AB3 are mandatory.

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Self-escalation | A Requester sends a role, a key list, a division, or a department in a request body or header. | Ticketing ignores the input. The role and the division come from the session and the ID token only. | BR1, BR4, BR26 | route test | planned |
| AB2 | Cross-role endpoint call | An IT Staff or a Requester calls a department or person-list endpoint directly. | 403. The data does not change. | BR21, BR26 | route test | planned |
| AB3 | Directory scraping | A Requester pages through the person list to read names and emails. | 403. No person data in the answer. | BR21 | route test | planned |
| AB4 | Parallel first login | Two tabs finish the first login of the same `sub` at the same time. | One person record exists. Neither request gets a 500. | BR4, BR5 | service test (parallel) | planned |
| AB5 | Out-of-order login | Login A (older claims) ends after login B (newer claims) for the same `sub`. | The record keeps the claims of the newer session start, not the older one. | BR4 | service test | planned |
| AB6 | Parallel department creation | Two first logins of different persons with the same new slug finish at the same time. | One department exists for the slug. Neither request gets a 500. | BR8 | service test (parallel) | planned |
| AB7 | Stale approver | The holder of the approve key loses the key or leaves the division, and the person does not log in again. | The back-channel mark hides the person from the lookup. After the next login the new keys apply. | BR14, BR18 | service test | planned |
| AB8 | Stale staff | A suspended IT Staff never logs in again. | The mark removes the person from the IT Staff list. | BR7, BR18 | service test | planned |
| AB9 | `is_system` bypass on approval | An `is_system` account that is not a candidate calls the approve action of a ticket. | S4 refuses: it checks the candidate record, not only the key. S1 tests that the lookup never returns the account. | BR14, BR19 | S4 route test; S1 service test | planned |
| AB10 | Self-approval | Budi holds the approve key, creates a ticket, and tries to approve it. | Budi is not a candidate of own ticket. The approve action is refused. | BR15 | S4 route test; S1 service test | planned |
| AB11 | Wrong grant in ERP | The ERP admin gives the approve key to a Role that is not a head. | Not detected by Ticketing. Residual risk, accepted: the grant is an ERP admin duty (BR13). The activity log of ERP shows the grant. | BR13 | none (operational) | accepted |

## SOP decisions

None yet. `feature-design` records them (delete strategy of a department and a person, D11).

## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; `docs/prd/README.md` → S1 |
| C2 | Actors, permissions, scope | Partial | Roles, keys, `is_system` (Q2), and the IT division (Q5) are clear. An approval key without a role key waits for Q6. |
| C3 | Scope and non-goals | Clear | `docs/prd/README.md` → S1 scope; D1 and Q3 (user) |
| C4 | Rules and examples | Partial | BR3 waits for Q6, BR4 for Q8, BR24 for Q10. The null division has no rule yet (Q7). Every other rule has an example. |
| C5 | Data, lifecycle, delete strategy | Partial | Person lifecycle is clear (Q4, BR18). A first login without a key waits for Q8. The delete strategy is a design choice (D11). |
| C6 | States and transitions | N/A | S1 has no status and no transition. The ticket statuses start in S2. |
| C7 | UX flow and list mode | Partial | Menu and home page are in FRM-IT-03 §XVI. The list mode (Q9) and the entries before their slice (Q10) are open. |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB11. Sources: the rules they test. |
| C9 | Integrations and background work | Clear | ERP claims and back-channel logout (`docs/modules/sso/README.md:234`, `:289`). No new queue, no Sheets, no S3. |
| C10 | Non-functional, privacy, compliance | Partial | Personal data (name, email) is kept in a local table. The first login without a key waits for Q8 (UU 27/2022 Pasal 16 ayat (2), Pasal 43). |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected. A new wire contract and five new keys follow in design (H06). |
| C12 | Terminology | Partial | "Department", "approve key", "backup-approve key", "akses berakhir", and "person" are not in `docs/product-context.md`. `ARC` adds them in design (item 1 of "For ARC"). |
| C13 | Completion signal | Partial | AC1 to AC40 cover BR1 to BR27. AC7, AC36, and AC40 wait for Q6, Q10, and Q8. |

## Clarifications

### Session 2026-12-16

Round 1 (user answers, relayed by the coordinator):

- Q1 (D2, mapping of an ERP division to a department) → A: Option 1. One department per `erp_division` slug, created automatically at the first login of a person with that slug. The IT Admin sets the display name. Until named, screens show the slug. (user) Applied to BR8, BR9, BR10, AC12 to AC15.
- Q2 (`is_system` account without a Ticketing key) → A: Option 1. The account gets the IT Admin role, menu, and home page. It never acts as a Requester. S2 adds an explicit block on ticket creation, because the `requirePerm` bypass stays. (user) Applied to BR19, AC30, AC31, AB9.
- Q3 (head and backup approver) → A: "use RBAC". (user) Follow-up answers:
  - Q3a → A: Two ERP permission keys in the Ticketing catalog and manifest: an approve key and a backup-approve key. `ARC` sets the names in design. The ERP admin gives them to the Role (division and Jabatan) of the department head and of the backup approver. Applied to BR11, AC16.
  - Q3b → A: The approver of a ticket is a person whose last-login division equals the division of the requester and who holds the approve key. When the requester holds the approve key (the requester is the head), the approval goes to a holder of the backup-approve key in the same division. When nobody qualifies, the existing FRM `R` rule applies: the IT Admin picks another approver on the ticket (F-09, S4). Applied to BR14, BR15, BR16, AC19 to AC24.
  - Q3c → A: Several holders in one division: every holder sees the ticket, the first approve or reject wins, and the others see the result. One approval level stays (FRM `R`). Applied to BR17, AC25, AC26.
  - Q3d → A: Ticketing has no head or backup setting. FRM-IT-03 lines 524-525 (mark `R`) are replaced by this decision. The `K` rule at line 523 holds: the key holder is the head. Applied to BR13, `Deviation from FRM-IT-03`, AC18. The draft rules for head and backup settings and for "belum lengkap" marking are removed.
  - Q3e → A: `docs/product-context.md` must change in design: the approver is the holder of the approve key in the division of the requester, and still not one of the three roles. This file does not edit product-context. Applied to "For ARC", BR12.
  - Q3f → A: The approval keys are defined in S1 (catalog and manifest), so the ERP admin uploads once and the directory stores them at login. The approval flow stays in S4. Applied to Scope, BR11.
- Q4 (access ended) → A: Option 1. Keep the person while tickets point to it. Mark the person "akses berakhir" when ERP ends the session by back-channel logout (suspend, Jabatan key change). Hide marked persons from the IT Staff list and the approver lookup until the next login clears the mark. Old tickets keep the name. (user) Applied to BR7, BR14, BR18, AC27 to AC29, AB7, AB8.
- Q5 (IT division creating tickets) → A: Option 1. No division check. The role comes from the keys and the role order only. The ERP admin must not give the Requester key to an IT Jabatan. (user) Applied to BR20, AC32.

ASSUMPTION rows (the start bundle shows them):

- ASSUMPTION A1: An IT Admin that also holds the IT Staff key appears in the IT Staff list, because BR7 lists by key. S5 can change it. Source: [Guessing]; FRM-IT-03 §XXII does not say.
- ASSUMPTION A2: The session limit stays 12 hours (`docs/modules/auth/README.md` → BR6). FRM-IT-03 §XII says 8 hours (`R`). Owner: `ARC`.
- ASSUMPTION A3: A department stays after its last person moves, or after ERP hides the division, because tickets point to it. Source: [Guessing]; the FRM stores the department on each ticket (§XIII).
- ASSUMPTION A4: An approver candidate must be in the same slug as the requester. The head of a parent division does not approve for a sub-division. The ERP admin gives the approve key to a Role of each division that has requesters. Source: user Q3b, literal reading.

## Ready

## Open questions

### Questions (round 2)

The recommended option is first. Reply with a number, "default", or free text.

**Q6 — Actors: Apakah key approve dan key backup-approve boleh dipegang tanpa key Pemohon?**
Kenapa penting: Kepala yang hanya memegang key approve tidak punya key peran, sehingga BR3 memberinya 403 dan ia tidak bisa menyetujui apa pun.
1. Tidak boleh: manifest mewajibkan key Pemohon sebagai prasyarat (`depends_on`) untuk kedua key approval (rekomendasi) — Pola prasyarat sudah ada (`permission-dependencies.ts`), ERP memvalidasi dependensi manifest (ERP SSO README BR24, `:296`), dan kepala tetap membuat tiket sebagai pemohon (FRM-IT-03 §IV). [Kemungkinan Besar]
2. Boleh, dan akun itu mendapat 403 sampai admin ERP menambah key peran — Tanpa aturan prasyarat, tetapi kesalahan hibah baru terlihat saat kepala gagal login.
3. Key approve sendiri cukup untuk mendapat peran Pemohon — Mengubah definisi peran (BR1) dan melanggar keputusan bahwa approver bukan peran (Q3e).

**Q7 — Rules: Apa yang terjadi pada orang yang `erp_division`-nya kosong (null)?**
Kenapa penting: Pencarian approver memakai divisi; tanpa divisi tidak ada kandidat, dan orang itu tidak punya department.
1. Orang itu tetap masuk, tanpa department. Tiket persetujuannya memakai jalur BR16 (Admin IT memilih approver lain). Admin IT melihat "tanpa department" di daftar (rekomendasi) — FRM-IT-03 baris 529 (`R`) sudah mengatur jalur "penyetuju belum ada"; ERP selalu mengirim slug, jadi kasus ini jarang (ERP `schema.prisma:235`). [Kemungkinan Besar]
2. Tolak login dengan 403 "divisi tidak terbaca" — Mencegah data cacat, tetapi memblokir karyawan karena kesalahan data. [Menebak]

**Q8 — Data and privacy: Apakah login pertama dari akun tanpa key Ticketing apa pun membuat baris person?**
Kenapa penting: Baris itu menyimpan nama dan email orang yang tidak mendapat peran. UU 27/2022 Pasal 16 ayat (2) membatasi data pada tujuan; D1 berkata "setiap login memperbarui" person.
1. Tidak membuat baris untuk login pertama tanpa key. Baris yang sudah ada selalu diperbarui, termasuk saat key dicabut (rekomendasi) — Orang tanpa peran muncul di tidak satu daftar pun, jadi baris itu tidak punya tujuan; pembaruan baris lama tetap perlu agar BR7 jalan. [Kemungkinan Besar; pasal dari ringkasan sekunder]
2. Selalu membuat baris (pembacaan harfiah D1) — Lebih sederhana, tetapi menyimpan data pribadi tanpa tujuan.

**Q9 — UX: Bagaimana mode muat daftar department dan daftar person (D10)?**
Kenapa penting: Setiap layar daftar baru perlu mode muat (`AGENTS.md` → Open decisions), dan jawaban ini masuk `ui.md`.
1. Berhalaman dari server (rekomendasi) — FRM-IT-03 §XI no. 21 (`R`): "Daftar berhalaman dari server". Jumlah department sama dengan jumlah ERP division, jadi daftar kecil. [FRM-IT-03]
2. Infinite scroll — Cocok untuk daftar panjang, tetapi daftar S1 pendek. [Menebak]
3. Semua baris dimuat sekaligus — Paling sederhana; berisiko jika daftar person tumbuh. [Menebak]

**Q10 — UX: Menu apa yang tampil di S1, saat layar tiket belum ada?**
Kenapa penting: FRM-IT-03 §XVI mendaftar menu akhir, tetapi Tiket saya, Antrean saya, Penugasan tiket, Kalender IT, dan Dasbor IT dibangun di slice lain.
1. Menu hanya memuat entri yang layarnya sudah ada: halaman awal per peran, dan Pengaturan untuk IT Admin; entri lain muncul bersama slice-nya (rekomendasi) — Mencegah tautan mati. [Menebak; tanpa sumber]
2. Tampilkan seluruh menu FRM sekarang, dengan halaman "belum tersedia" — Pengguna melihat bentuk akhir, tetapi ada tautan mati dan pekerjaan UI yang dibuang.

### For ARC (not questions to the user)

1. `docs/product-context.md` must change in design: the approver is the holder of the approve key in the division of the requester. It is still not one of the three roles of the role order. Add the terms department, approve key, backup-approve key, person, and "akses berakhir" to the vocabulary.
2. Set the names, levels, and prerequisites of the five new keys (`permission-levels.ts`, `permission-dependencies.ts`), and the group labels for the ERP manifest.
3. Operational rules for the ERP admin, to put in the ERP hand-off: give the approve key and the backup-approve key to the Role of the head and of the backup approver of each division that has requesters (A4); never give the Requester key to an IT Jabatan (BR20).
4. S2 adds the explicit block on ticket creation for an `is_system` account (BR19). S4 checks candidacy in the approve action (AB9, AB10).
5. Session length: FRM 8 hours versus Ticketing 12 hours (A2).

# RBAC per-action and data-scope keys

Status: implemented ([2026-12-17-rbac-per-action-keys](../../plans/2026-12-17-rbac-per-action-keys.md); merged in PR #154, `8180f11`; QA PASS in [`rbac-per-action-keys`](../../qa/2026-12-17-rbac-per-action-keys.md), signed 2026-12-17, and [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18)
Owner modules: backend `apps/api/src/middleware/permission.ts` and the route files of every module, contract `packages/shared/src/rbac/`, frontend `apps/web/src/features/auth/`
Base path: none (no new endpoint)
Plans: [2026-12-17-rbac-per-action-keys](../../plans/2026-12-17-rbac-per-action-keys.md)

> History note: the old role design was replaced by this module on 2026-12-17. Each mention of `ticketing:role:*`, `requireRole`, `deriveRole`, `holdsItStaffKey`, and `holds_*_key` in this folder describes the replaced design (history) or the removal.

## Purpose

Before this change, Ticketing had three role keys. Each route checked a role key and then a derived role. This change moved
all authorization to one key for each action and each data scope. ERP-FLAMBOYAN holds the keys, and the ERP Jabatan
presets equal FRM-IT-03 §IV. The change replaces decision 6 of [ADR 0012](../../architecture/0012-person-directory-and-roles.md)
and closes gap C6 of [`frm-it-03-rev01.md`](../../prd/frm-it-03-rev01.md) §3.4.

## Problem and impact

**Problem.** The role model has four weak points.

1. A role key is too coarse. FRM-IT-03 §IV lists 15 actions with four scopes (own, assigned, all, none). Three keys cannot express them.
   The ERP admin cannot give "reply to own tickets" without "assign tickets".
2. The role is derived in code (`deriveRole`) and checked a second time (`requireRole`). The same rule lives in two places: the key and the
   role order. The two checks disagree in edge cases. Gap C6 is one: the department and person routes have no `requireRole`.
3. `GET /api/app/tickets/categories` refuses the IT Staff because the route lists roles by hand (Rev.01 §2 row 6).
4. The permission source of truth is ERP, but ERP sees only three role names. It cannot show what a Jabatan may do.

**Who has it.** The ERP admin (grants keys), the IT Admin (cannot delegate one action), and the developer (two checks per route).

**Outcome.** Every route names one action key. The service reads the data scope from the keys. No `role`, `deriveRole`, or `requireRole` remains
in code or contract. The ERP manifest lists the new keys. Three ERP Jabatan presets equal FRM-IT-03 §IV.

**Success signal.**

1. A test maps each cell of the FRM-IT-03 §IV matrix to a key and a route, and it passes for the three presets.
2. A grep for `requireRole`, `deriveRole`, and `holds_*_key` finds nothing in `apps/` and `packages/`.
3. The ERP admin can build the three Jabatan from the change document without an ERP code change.

**Non-goals.**

- No organization or tenant scope (`AGENTS.md` → Open decisions).
- No change to a ticket rule, a status, or a transition. Only who may trigger them.
- No ERP code. This branch writes the ERP change as a document.
- No code in this branch. Code waits until wave 1 is merged.

**Affected.** Modules `ticket` (work, assignment, reply, summary, dashboard, notification, automation), `department`, `category`, `holiday`,
`it-calendar`, `auth`, `me`, `activity-log`, `integration-client`. Data: `persons` (three key flags). Contract: `/me`, the permission registry,
the manifest file. Web: auth store, `<Can>`, sidebar. Docs: 337 rows in 45 files cite the role keys.

## Codebase findings

Evidence uses `path:line` at `a781edf`.

**Exists**

- Registry of 7 keys (4 foundation keys and 3 role keys): `packages/shared/src/rbac/permissions.ts:1-10`. Levels and prerequisites are data files:
  `permission-levels.ts:19-32`, `permission-dependencies.ts:5-13`. The manifest builder is `sso-manifest.ts:21-33`. The file
  `docs/integration/ticketing-permissions.json` is its output.
- `requirePerm` lets `is_system` pass every key (`apps/api/src/middleware/permission.ts:13-16`). `requireAnyPerm` does the same (`:49`).
- `requireRole` checks the derived role (`permission.ts:29-37`). `deriveRole` has the order IT Admin, IT Staff, Requester, and gives `it_admin`
  to an `is_system` account without a role key (`packages/shared/src/rbac/roles.ts:20-37`).
- `holdsItStaffKey` reads the real IT Staff key, because the bypass is not a key (`permission.ts:43-44`).
- `persons` keeps three flags, `holds_requester_key`, `holds_it_staff_key`, `holds_it_admin_key` (`apps/api/prisma/schema.prisma:149-151`).
  Users of the flags: the assignable staff list (`ticket.service.ts:617`, `it-calendar.service.ts:200`), the IT Admin recipients
  (`notification.service.ts:82`, `ticket-waiting.service.ts:72`, `target-missed.service.ts:25`), the workload card (`dashboard.service.ts:72-78`),
  and the person list filter (`person.service.ts:33`).
- The role decides the data scope in services: `readerScope` (`ticket.service.ts:326-327`), `lockForWork` (`work.service.ts:123-125`),
  `lockForReply` and the attachment scope (`reply.service.ts:57-59`, `:162`), `ticketAccess` (`packages/shared/src/ticket/ticket-access.ts:9-15`),
  the calendar filter rules (`it-calendar.service.ts:49-51`), and `actorKindsOf` (`ticket.utils.ts:98-126`) that feeds `allowed_actions`.
- Guard count: 17 route files and 57 guard registrations. Pattern 1: `requirePerm(adminKey)` + `requireRole("it_admin")` (holiday, category, ticket
  assignment, summary, dashboard, target-default). Pattern 2: `requireAnyPerm(three keys)` + `requireRole(three roles)` (ticket reads, replies,
  calendar, bell, counters). Pattern 3: `requirePerm` alone (department, person, activity-log, integration-client).
- `/me` returns `role` (`me.service.ts:32`, `packages/shared/src/me/me.schema.ts:15`).
- The web app has no ticket screen yet. Its permission layer is generic: `usePermissions`, `<Can>`, `requirePermission`, and the sidebar `perm` field
  (`apps/web/src/features/auth/use.permissions.ts`, `apps/web/src/components/layout/sidebar.config.ts:29`). Nothing in `apps/web` reads `role` or the three role keys.
- FRM-IT-03 §IV matrix: 15 actions by 4 actors (`/tmp/ticket-roles-department/frm-it-03.txt:198-284`). The Penyetuju column is void (Rev.01 §1).

**Reuse**

- The manifest pipeline (catalog, levels, prerequisites, `sso-manifest.test.ts`) needs only new rows.
- `requirePerm`, `requireAnyPerm`, `<Can>`, and `requirePermission` need no new primitive. Check rule BSEC001 already forces a named key on each route.
- The history, notification, and calendar code reads "holders of a key". A key snapshot on `persons` serves all of them.

**Affected**

- Docs that cite role keys: department 43 rows, ticket and its sub-modules about 150, notification 12, it-calendar 10, holiday, category, dashboard, summary,
  product-context (3), and the ADRs 0007, 0011, 0012.
- Tests: every route test that logs in as a "role" fixture. Web fixture `web-session-fixture-role` (plan 2026-12-17).
- Rev.01 rows: §1 "Session and identity" (`users.role`), §2 row 6, §3.4 C6, LG-02, LG-04.

**Not found**

- Any ERP support for a Jabatan preset. The manifest has `key`, `description`, `group`, `level`, `depends_on` only. The admin builds each
  Jabatan by hand in the Hak Akses editor. ERP `docs/integration/sso.md:77-102` and ERP `docs/modules/sso/README.md` BR22 to BR29. [Certain]
- Any ERP rule that two keys conflict. [Certain]
- Any sign of a production Ticketing deployment: no FE ticket screens, BE merged on 2026-12-17. [Guessing]

**Practice** (sources)

- Practice: deny by default and least privilege. Access needs an explicit grant, and the owner can justify each grant. OWASP Authorization Cheat Sheet,
  <https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html>. [Likely: read from search snippets, not the full page]
- Practice: check the function (BFLA, API5:2023) and the object (BOLA, API1:2023) on every call. A key decides the function. The service decides the object. OWASP API Security Top 10 2023,
  <https://owasp.org/projects/api-security-project>. [Likely]
- Practice: a conflict between two duties is a static separation of duty constraint on role assignment. The model puts it where the assignment happens, here ERP.
  NIST RBAC, ANSI/INCITS 359, <https://csrc.nist.gov/projects/role-based-access-control>. ERP has no such constraint [Certain], so Q2 moved it to the presets and tests.
- Practice: ERP applies a satellite catalog by upload. A new key belongs to no Jabatan until the admin grants it. A key left out of the file is retired, and it stays held while
  a Jabatan holds it. ERP `docs/integration/sso.md:94-102`. [Certain]
- Prior art in this repo: `L073` (a master list that splits per key needs every picker updated). `L054` (a super-admin session proves nothing about a limited key).

**Recommendation.** Take model A: one self-contained key per action and scope (Q1). Keep `requirePerm` and `requireAnyPerm`. Remove `requireRole`, `deriveRole`,
and the three flags. Build the data scope from the keys in one shared function. Write the ERP change first, then the code (Q4).

## Actors and permissions

Prefix `ticketing:`. Q1 chose one key per action and scope. The suffix `-own` means `requester_id` is the person. The suffix `-assigned`
means `assignee_id` is the person. The suffix `-all` means no row filter. An action without a suffix has a fixed scope that the action name implies.
Level is the ERP level (`view`, `manage`, `full`). `actor` = no `is_system` bypass (BR8).

| Key | Level | Needs | Action (FRM-IT-03 §IV) | Actor |
|---|---|---|---|---|
| `ticket:create` | manage | `ticket:read-own` | Create a ticket | yes |
| `ticket:read-own` | view | - | See own tickets | yes (A6) |
| `ticket:update-own` | manage | `ticket:read-own` | Edit title, description, type, category of own `new` ticket (Rev.01 BR28) | yes |
| `ticket:cancel-own` | manage | `ticket:read-own` | Cancel own `new` unassigned ticket (T4) | yes |
| `ticket:reopen-own` | manage | `ticket:read-own` | Reopen own resolved ticket | yes |
| `ticket:reply-own` | manage | `ticket:read-own` | Reply on own ticket; remove own reply or attachment (BR25) | yes |
| `ticket:read-assigned` | view | - | See assigned tickets and the worklist | yes (A6) |
| `ticket:reply-assigned` | manage | `ticket:read-assigned` | Reply on an assigned ticket | yes |
| `ticket:work` | manage | `ticket:read-assigned` | Start, request info, resolve (assigned tickets only) | yes |
| `ticket:close-assigned` | manage | `ticket:read-assigned` | Close, close without response (assigned tickets) | no |
| `ticket:read-all` | view | - | See every ticket; the assignment list | no |
| `ticket:reply-all` | manage | `ticket:read-all` | Reply on any ticket | yes |
| `ticket:close-all` | full | `ticket:read-all` | Close, close without response (any ticket) | no |
| `ticket:assign` | full | `ticket:read-all` | Assign, reassign, set priority and target; read the target suggestion | no |
| `ticket:reject` | full | `ticket:read-all` | Reject a new ticket | no |
| `ticket:reclassify` | full | `ticket:read-all` | Change type and category | no |
| `calendar:read` | view | - | IT work calendar | no |
| `notification:read` | view | - | Bell: list, seen, read (own rows) | no |
| `category:read` | view | - | Active categories for the forms (Rev.01 §2 row 6) | no |
| `category:manage` | full | `category:read` | Settings list, add, rename, order, deactivate | no |
| `dashboard:read` | view | - | Dasbor IT cards and counts | no |
| `holiday:read` | view | - | Holiday list | no |
| `holiday:manage` | full | `holiday:read` | Add, rename, delete a holiday | no |
| `target-default:read` | view | - | Default target hours | no |
| `target-default:manage` | full | `target-default:read` | Change default target hours | no |
| `department:read` | view | - | Department list | no |
| `department:manage` | full | `department:read` | Rename a department | no |
| `person:read` | view | - | Person list and IT Staff list | no |
| `activity-log:read`, `activity-log:clean`, `integration:read`, `integration:manage` | as today | as today | Foundation keys, unchanged | no |

The three keys `role:requester`, `role:it-staff`, and `role:it-admin` leave the registry. That makes 32 keys (the ERP limit is 200).

**Presets** (ERP Jabatan, FRM-IT-03 §IV; BR6). The ERP admin builds each Jabatan with these keys. The foundation keys stay outside the presets.

| Jabatan preset | Keys |
|---|---|
| Pemohon (Requester) | `ticket:create`, `ticket:read-own`, `ticket:update-own`, `ticket:cancel-own`, `ticket:reopen-own`, `ticket:reply-own`, `calendar:read`, `notification:read`, `category:read` |
| Staf IT | `ticket:read-assigned`, `ticket:reply-assigned`, `ticket:work`, `ticket:close-assigned`, `calendar:read`, `notification:read`, `category:read` |
| Admin IT | `ticket:read-all`, `ticket:reply-all`, `ticket:close-all`, `ticket:assign`, `ticket:reject`, `ticket:reclassify`, `calendar:read`, `notification:read`, `category:read`, `category:manage`, `dashboard:read`, `holiday:read`, `holiday:manage`, `target-default:read`, `target-default:manage`, `department:read`, `department:manage`, `person:read` |

The Penyetuju preset is void (Rev.01 §1). The Admin IT preset has no `ticket:work`: an ERP admin adds it to a person who also works tickets
(Rev.01 §1, "Ticket actions", BR4 of the work module).

## Scope

In scope:

- The key catalog, the levels, the prerequisites, and the regenerated manifest file.
- Guards: every route of the 17 files names an action key. `requireRole`, `deriveRole`, `holdsItStaffKey`, and the three flags go.
- A shared function that turns the key list into the data scope of a request.
- `allowed_actions` and the actor kinds computed from keys and the relation to the ticket.
- The person directory keeps the key snapshot (replaces the three flags) and a migration backfills it.
- `/me` and the web home page, menu, and guards read keys.
- The ERP change document with the order of the release and the presets.
- Tests: the FRM §IV matrix test, and 401, 403, and scope tests per route.

Out of scope:

- A new ticket rule or a new status.
- ERP code, ERP Jabatan data, and the ERP admin's own work (a task of the ERP team).
- An organization boundary (open decision).
- Data scope by department. Access never depends on the department (department BR3).

## Business rules

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Authorization uses permission keys only. No guard, service, or contract field uses a role. | Rev.01 §2 row 6 (user, 2026-12-17); replaces ADR 0012 decision 6 | guard + service | implemented |
| BR2 | The registry holds the keys of the table in "Actors and permissions". The three role keys leave the registry. | Rev.01 §2 row 6; user Q1 | shared registry | implemented |
| BR3 | Each action key checks its own scope. A suffix names the scope; a key without a suffix has the fixed scope of its action (`work`: assigned; `assign`, `reject`, `reclassify`: all). An action key never reads a `read-*` key. | user Q1; OWASP API1, API5 | guard + service | implemented |
| BR4 | The read scope of a person is the union of its read keys: own rows (`requester_id`), assigned rows (`assignee_id`), or all rows. The same union rule holds for `reply-*` and `close-*`. | FRM-IT-03 §IV; user Q1 | service | implemented |
| BR5 | A route without the key answers 403. A ticket outside the scope of the key answers 404, as today. | KM-01, KM-02 (Rev.01 §3.5); OWASP API1 | guard + service | implemented |
| BR6 | The ERP Jabatan presets equal FRM-IT-03 §IV. A shared data file holds the three presets. A test proves that each preset key is in the registry and that each matrix cell maps to the right key. | Rev.01 §2 row 6 (user) | shared data + test | implemented |
| BR7 | Ticketing refuses no combination of keys. A person who holds several presets gets the union of the rights, including `ticket:create` together with an IT key. The ERP admin must not give the Requester keys to an IT Jabatan. | user Q2 (2026-12-17); department BR15 | operational rule + preset test | implemented |
| BR8 | The `is_system` bypass applies to every key except an `actor` key. An `is_system` account passes a non-actor key. It acts through an actor key only when it holds the key. | user Q3 (2026-12-17); department BR14, work BR4 | `requirePerm`, `requireAnyPerm` | implemented |
| BR9 | Gap C6 closes by design. The department routes use `department:read` and `department:manage`. The person routes use `person:read`. No guard reads a role, so no account state skips a check. | Rev.01 §3.4 C6 | guard | implemented |
| BR10 | The person directory keeps the Ticketing keys of the last login. "Holders of a key" is read from it. Assignable staff are the holders of `ticket:work`. "Every IT Admin" (notification recipients, dashboard) means the holders of `ticket:assign`. | department BR4, BR7; ASSUMPTION A1 | `person-directory` + services | implemented |
| BR11 | `allowed_actions` of a ticket depends on the keys of the viewer, the relation to the ticket (requester or assignee), and the status. It does not depend on a role. | ticket ADR 0013, 0016; FRM-IT-03 §IV | `allowedActions` | implemented |
| BR12 | `GET /api/app/me` returns the key list and no `role`. The web chooses the home page and the menu from the keys. The entry "Dashboard" shows only to a person whose home page is the greeting page: rows 1 to 3 of [ui.md](ui.md) → Home page by keys do not match, and row 4 matches (decision D4). Superseded on 2026-12-21: the greeting page and its entry are removed, and the home order is [dashboard BR2–BR4](../dashboard/README.md#business-rules). | ASSUMPTION A2; LG-04; user Q5 | `/me` + web | implemented for `/me`, the shell gate, and the `/` redirect (`homeFor`); the D4 entry rule was removed on 2026-12-21 (plan `single-it-dashboard`) |
| BR13 | The categories read for the forms uses `category:read`. All three presets hold it. | Rev.01 §2 row 6; ASSUMPTION A3 | guard | implemented |
| BR14 | The calendar filter "request type" needs `ticket:read-assigned` or `ticket:read-all`. The filter "Tiket saya" needs `ticket:read-own`. The server refuses the filter otherwise. | Rev.01 §1 Calendar (S11 Q3) | service | implemented |
| BR15 | The ERP change goes first: ERP uploads the new manifest and the admin grants the presets before Ticketing deploys the code. The new manifest does not list the three role keys. ERP retires a role key that a Jabatan still holds. | user Q4 (2026-12-17); ERP `sso.md:94-102` | release order (document) | implemented (document); the release waits for QA |
| BR16 | The migration fills the new key snapshot of each existing person from the three old flags with the preset of the matching role. The next login replaces it with the real keys. | user Q4 | migration | implemented |
| BR17 | A key change in ERP reaches Ticketing at the next login. ERP ends the sessions of the Jabatan when its keys change. | department BR22; ERP BR21 (`docs/modules/sso/README.md:292`) | ERP + auth | implemented in Ticketing (key snapshot at login); the session end is an ERP behavior |
| BR18 | Every route has a route test for 401, 403 (key missing), and the scope. The test list comes from one table of route, key, and scope. | AGENTS.md → Testing policy | tests | implemented. The route-key table holds 65 rows and covers every route under `modules/application/` except `me/` (AC23); it also lists `activity-log` and `integration-client` |

## Acceptance criteria

Example persons: Rina and Dani (Requester preset), Gita (Requester preset, no department), S1 and S2 (Staf IT preset), A1 and A2 (Admin IT preset),
Eka (Requester preset and `ticket:work`), A3 (Admin IT preset and `ticket:work`), Z (`is_system`, no Ticketing key), Y (`is_system`, holds `ticket:create`),
Noa (no Ticketing key).

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR3 | Given Rina (Requester preset), when she creates a ticket, then 201. Given S1, when S1 creates a ticket, then 403 and no ticket exists. | - | route test (LG-02) |
| AC2 | BR3 | Given S1 (only `ticket:read-assigned`, `ticket:work`), when S1 opens `GET /tickets/assignments`, then 403. | - | route test |
| AC3 | BR3 | Given A1 holds `ticket:assign` without `ticket:work`, when A1 starts ticket TKT-5 assigned to A1, then 403. | - | route test |
| AC4 | BR4 | Given Eka holds `ticket:read-own` and `ticket:read-assigned`, when Eka lists tickets, then `GET /tickets` lists her own tickets and the worklist (`GET /tickets/worklist`) lists the tickets assigned to her. | - | service test |
| AC5 | BR4 | Given a person holds `ticket:reply-own` and `ticket:reply-all`, when the person replies on a ticket of Rina, then 201. Given only `ticket:reply-own`, then 404 on the ticket of Rina. | - | route test |
| AC6 | BR5 | Given Dani owns TKT-3, when Rina (Requester preset) reads TKT-3, then 404. Given Noa (no key), when Noa reads TKT-3, then 403. | - | route test (KM-01, KM-02) |
| AC7 | BR6 | Given the three presets, when the matrix test runs, then each of the 15 actions of §IV maps to the keys of the actors that have "Ya", "Miliknya", "Tugasnya", or "Semua", and to no other actor. | - | shared test |
| AC8 | BR6 | Given a preset lists a key that the registry lacks, when the shared test runs, then it fails. | - | shared test |
| AC9 | BR7 | Given Eka holds `ticket:create` and `ticket:work`, when Eka creates a ticket, then 201. The registry has no conflict rule. | - | route test |
| AC10 | BR8 | Given Z (`is_system`, no key), when Z reads `GET /tickets/assignments`, then 200. When Z creates a ticket, then 403. When Z starts a ticket, then 403. | - | route test |
| AC11 | BR8 | Given Y (`is_system`, holds `ticket:create`), when Y creates a ticket, then 201. | - | route test |
| AC12 | BR9 | Given Y (`is_system`, holds `ticket:create`), when Y opens `GET /departments`, then 200 (a non-actor key passes). Given Rina, then 403. Given Noa, then 403. | - | route test (C6) |
| AC13 | BR10 | Given S1 logs in with `ticket:work` and S3 never logged in, when A1 lists the assignable staff, then the list has S1 and not S3. | assign dialog | service test |
| AC14 | BR10 | Given A1 and A2 hold `ticket:assign`, Rina creates a ticket, then A1 and A2 get "Ticket created". A person with `ticket:read-all` only gets none. | bell | service test |
| AC15 | BR11 | Given TKT-7 is `new` and Rina holds `ticket:update-own` and `ticket:cancel-own`, then `allowed_actions` for Rina has `edit` and `cancel`. For S1 it is empty. | detail | service test |
| AC16 | BR12 | Given Rina logs in, when she reads `GET /me`, then the body has the key list and no `role` field. | - | route test (LG-01) |
| AC17 | BR12 | Given Noa has no key, when Noa reads `GET /me`, then 200 and the key list is empty (LG-04). Every guarded route answers 403. | Akses ditolak | route test |
| AC18 | BR13 | Given S1 (Staf IT preset), when S1 reads `GET /tickets/categories`, then 200. Given Noa, then 403. | - | route test |
| AC19 | BR14 | Given S1, when S1 filters the calendar by request type, then 200. Given Rina, then 403 `CALENDAR_FILTER_FORBIDDEN`. Given Rina filters "Tiket saya", then 200. Given S1, then "Tiket saya" gives 403 `CALENDAR_FILTER_FORBIDDEN`. | calendar | service test |
| AC20 | BR15 | Given the new manifest, when the shared test runs, then it lists no `ticketing:role:*` key, and the file equals the generated output. | - | shared test |
| AC21 | BR16 | Given a person row with `holds_it_staff_key` true before the migration, when the migration runs, then the key snapshot holds the Staf IT preset. | - | migration test |
| AC22 | BR17 | Given ERP removes `ticket:assign` from the Admin IT Jabatan, when A1 logs in again, then `ticket:assign` calls answer 403. | - | route test |
| AC23 | BR18 | Given any route of the 17 files, when the route table test runs, then the route is in the table with a key and a scope, and a 401, 403, and scope case exists. | - | route test (`route-keys.route.test.ts`, `route-keys.scope.route.test.ts`) |
| AC24 | BR12 | Given Rina (Pemohon preset), S1 (Staf IT preset), and A1 (Admin IT preset), when each opens the menu, then no entry "Dashboard" shows. Given Z (`is_system`, no key), or a person who holds only `activity-log:read`, then the entry shows and opens `/`. | menu | Superseded on 2026-12-21 by dashboard AC1, AC4, AC13: no account sees the entry "Dashboard" (`sidebar.permissions.test.ts`, `use.navigation.test.tsx`) |

QA scope: black box AC1 to AC24 (position `QA`, holder Ragel, outside this branch); white box BR1 to BR18. The QA report goes to `docs/qa/`.

## Abuse cases

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Key without its read key | The ERP admin grants `ticket:assign` without `ticket:read-all` | The action works on a ticket that the person cannot list. The service checks only `ticket:assign` and its scope (all). The ERP editor warns through `depends_on`. | BR3 | route test | implemented |
| AB2 | Wide combination | A person holds a Requester preset and an Admin IT preset | The union applies: the person creates and assigns. Ticketing does not refuse it (Q2). The ERP change document lists the check for the ERP admin. | BR7 | route test | implemented |
| AB3 | Bypass as Requester | `is_system` account creates a ticket without the key | 403 (actor key) | BR8 | route test | implemented |
| AB4 | Cross-scope read | Person with `ticket:read-assigned` requests a ticket that is not assigned to the person | 404, not in the list | BR4, BR5 | route test | implemented |
| AB5 | Stale key | ERP removes a key and the session cache still holds it | The access token has the key list of the login. ERP ends the sessions on a Jabatan change, and `authenticate` checks the session each request (30 s cache). | BR17 | route test | implemented |
| AB6 | Unknown or retired key in the token | A token holds `ticketing:role:it-admin` after the cut | No route accepts it. The registry has no such key, so a guard that names it does not compile. | BR2 | typecheck | implemented |
| AB7 | Mass assignment of keys | Client sends `permissions` in a body | Strict schemas give 422. Keys come only from the session. | BR1 | route test | implemented |
| AB8 | Wrong deploy order | Ticketing deploys before ERP grants the new keys | Every person gets 403 until the grant. The ERP change document puts ERP first and gives a smoke check. | BR15 | document | implemented (document) |
| AB9 | Notification to a person who lost the key | Person lost `ticket:assign`, keeps the old snapshot until the next login | The person can get a notification until the next login (as ADR 0012 consequence). The click gives 404 or 403. | BR10, BR17 | service test | implemented |

## SOP decisions

Record: [ADR 0023](../../architecture/0023-per-action-permission-keys.md).

| Rule | Decision | Reason |
|---|---|---|
| S01, S05 | Each route names its keys in its own guard. No role check follows it | One check per route is easy to audit; BSEC001 already requires the named key |
| S05 | The data scope comes from one shared function of the held keys (`flow.md` → Data scope) | The role branches repeat in five services today |
| A08 | `effectiveKeys` and `ticketScope` live in `packages/shared`; the holder helper lives in `apps/api/src/lib/` and imports no module | `lib/` never imports `modules/` |
| D11 | Hard delete of key rows that the new login does not list | A snapshot, not a record. ERP keeps the grant history |
| `schema-design.md` §1 | A child table `person_permissions`, not an array column | Every reader filters by key |
| H06 | Remove `role` from `/me` and `/persons` in one contract lock | The only client is `apps/web`, and it reads neither |
| user Q4 | The migration and the code ship together; the ERP change goes first | No transition code (Q4) |

## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | Rev.01 §2 row 6, §3.4 C6, user brief 2026-12-17 |
| C2 | Actors, permissions, scope | Clear | FRM-IT-03 §IV; key table above; user Q1 to Q3. No organization isolation assumed |
| C3 | Scope and non-goals | Clear | Scope section; user brief ("DISCOVERY AND DESIGN ONLY") |
| C4 | Rules and examples | Clear | BR1 to BR18, AC1 to AC23 |
| C5 | Data, lifecycle, delete strategy | Partial | The key snapshot replaces three flags (BR10, BR16). Column shape is a design choice (assumption A1) |
| C6 | States and transitions | N/A | No status or transition changes (BR11 changes only who triggers) |
| C7 | UX flow and list mode | Partial | No new screen. The menu, home page, and Akses ditolak page read keys (BR12). `ui.md` records them. No list screen, so no list mode |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB9 |
| C9 | Integrations and background work | Clear | ERP manifest and order (BR15). Jobs read the snapshot (BR10) |
| C10 | Non-functional, privacy, compliance | Clear | Keys are in the access token and the session only. Person snapshot holds keys, no new personal data. Audit: activity log of the manifest upload is in ERP |
| C11 | Impact on modules and the contract | Clear | Codebase findings → Affected |
| C12 | Terminology | Clear | Requester, IT Staff, IT Admin stay as preset names. "Preset" and "key snapshot" are new; `ui.md` and ADR 0023 define them |
| C13 | Completion signal | Clear | AC1 to AC23; success signal |

## Clarifications

### Session 2026-12-17

- Q1: key shape → A. One self-contained key per action and scope (about 30 keys). (user, recommended)
- Q2: who keeps "the IT team does not create tickets" and the one-role rule once no role exists? → Only the ERP presets, with a preset test and an ERP change document.
  Ticketing refuses no key combination. Department BR2 and the AC "Eka gets 403" change. (user, recommended)
- Q3: `is_system` bypass → applies to non-actor keys only. Actor keys: create, update-own, cancel-own, reopen-own, reply-own, reply-assigned, reply-all, work. (user, recommended)
  Consequence: an `is_system` account replies only with a real reply key. Today it replies as IT Admin through the role. See assumption A4.
- Q4: release order → no production use. ERP first (new manifest, presets), then the Ticketing code. One manifest, no transition manifest. (user, recommended)
- Q5 (2026-12-17, SA Epheyy): does the sidebar entry "Dashboard" stay after the home page per preset → Only for a person whose home page is the greeting page. For the three presets it opens the same page as another entry. (user) Applied to BR12, AC24, `ui.md` → Menu.
- ASSUMPTION A1: "holders of a key" comes from a key snapshot on `persons`, not three flags. Design choice D1 (2026-12-17): a child table `person_permissions` (`backend-database` `schema-design.md` §1 forbids a new array column that a query filters on). See `data.md`.
  Assignable staff = holders of `ticket:work`. IT Admin recipients = holders of `ticket:assign`.
- ASSUMPTION A2: `/me` drops `role`. The web home page comes from the keys: `ticket:read-all` gives Penugasan, else `ticket:read-assigned` gives Antrean saya, else `ticket:read-own` gives Tiket saya. LG-04 changes from "role null" to "empty key list". Default applies.
- ASSUMPTION A3: `category:read` is a new key. The three presets hold it. Default applies.
- ASSUMPTION A4: reply keys are actor keys (from Q3). The `is_system` account loses reply rights unless it holds a reply key. Default applies. Say `ubah` at the Ready stop to make `reply-all` a non-actor key.
- ASSUMPTION A6 (design, 2026-12-17): `ticket:read-own` and `ticket:read-assigned` are also actor keys, beyond the list of Q3. Reason: department BR14 and BR20 say that an `is_system` account has no "Tiket saya" and no
  "Antrean saya" entry. If the two keys passed the bypass, the menu would show both. The effect on the API is nil: the scope is the rows of the person. Say `ubah` to drop this.
- ASSUMPTION A5: the module docs of the old role model (337 rows) change in the code wave, in the records task of the plan, not in this branch. This branch writes the target model in `docs/modules/rbac/` and ADR 0023.

## Ready

Ready: 2026-12-17, user (Mikael) — the Definition of Ready holds (`feature-discovery` step 7). The registry adds 28 keys (32 with the 4 foundation keys). 

SA hand-off (2026-12-17): `ui.md` written (screen flow, home page by keys, menu keys, permission matrix). Self-review part A passed: each answer appears in the docs, assumptions A1 to A6 are rows in Clarifications, each AC is testable, no matrix cell is empty.
For ARC: (1) A6 widens the actor list of Q3 by two keys; (2) the ticket screen routes in `ui.md` are provisional; (3) the 337 old doc rows change in the code wave. ARC wrote `api.md`, `data.md`, `flow.md`, ADR 0023, and the ERP change document in the same pass (solo holder).

## Open questions

- None open. Assumptions A1 to A5 show in the start bundle.

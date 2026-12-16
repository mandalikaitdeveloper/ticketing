# Security review: ticket-roles-department, BE track (S1)

Scope: apps/api (modules `department/`, `department/person/`, `me/`, `auth/auth.service.ts`, `lib/person-directory.ts`, `app.routes.ts` mount)
Skill: backend-security-review
Reviewer: claude:claude-sonnet-5-5 (BE executor, self-review of the builder; the CODE review by another model family follows)
Base: 69203aa. Tasks: T7 to T13 (commits 6f253f5, 96d7a7a, d5b4fd3, 3c707c3, 772f840, 777e8ab, 2064669)
Findings: none high or medium. Two low findings, both accepted (F1 stale-free login failure on blank ERP claims, F2 no trigram index on directory search). One note on the activity log text (F3).
Remediation: none needed. F1 is documented behavior (flow.md → Login write, step 6). F2 and F3 are accepted limits with the reasons below.
Re-review: routes re-listed after the last commit; after commit dd3b4b7 `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` printed `security-quality: PASS (24 changed files, 1 security scope(s))`; the CODE review round 1 (docs/reviews/2026-12-17-ticket-roles-department-be-code-r1.md) added one test only; affected tests, `apps/api gate` (conventions, arch 15 pass, typecheck), and the full `apps/api test` (551 pass) green.
Status: PASS

## Routes reviewed: 4

| Route | Gate | Tests |
|---|---|---|
| `GET /api/app/me` | authenticated only (S01 exception, `me/`); reads the own SSO session of the token | 401 without a token, own-session scope, ended and expired session 401, role cases AC1 to AC7, AC22, AC24 |
| `GET /api/app/departments` | `requirePerm(roleItAdmin)` first, then `validate("query")` | 401; 403 for Requester, IT Staff, no role key; 200 IT Admin; 200 `is_system` with and without keys (N3); 422 for an unknown, zero, or oversized query |
| `PATCH /api/app/departments/:slug` | `requirePerm(roleItAdmin)`, `validate("param")`, `validate("json")` | 401; 403 ×3 with the name unchanged; 200; `UPDATE` activity row; 404; 422 for empty, blank, long, missing, unknown, `division`, `slug` |
| `GET /api/app/persons` | `requirePerm(roleItAdmin)`, `validate("query")` | 401; 403 ×3 with no person data in the answer; 200 with the shared schema; filters; `is_system` 200; 422 |

The login (`/api/auth/sso/callback`) is an SSO protocol route (S01 exception). Its credential is the state cookie, PKCE, and the ID token. The change adds only a directory write inside its transaction.

## Business rules without a test (step 0)

None open. Map: BR1, BR2, BR14 (`me.route.test.ts`, `person.service.test.ts` derived role), BR3 (AC6 `me` 200 `role: null`, route 403 ×3), BR4 and BR5 (`person-directory.test.ts`, `start-session.test.ts`, callback tests), BR6 and BR7 (`person.service.test.ts`: AC10, AC11, AC19, AC21, A1), BR8 (AC12, AB6), BR9 (AC13, AC14), BR10 (AC15, AC16), BR16 and BR21 (route tests 401 and 403), BR17 (`directory-tables.migration.test.ts`, AC26). BR11, BR12, BR13, BR15, BR18 to BR20, BR22 belong to the contract, the web, or ERP; BR13 and BR15 hold by construction (no delete path for a person, no division input to `deriveRole`) and AC24 proves BR15.

## Findings

### 🔴 Must fix
None.

### 🟡 Should fix (accepted)
1. **F1: `apps/api/src/modules/auth/auth.service.ts` (`startSession`) — a blank-only ERP claim fails the login (S22, E04).**
   A signed ID token with a name, sub, or division that holds only spaces passes `IdTokenClaimsSchema` (`min(1)`), then the CHECK `persons_name_not_blank` (or the department slug CHECK) fails inside the login transaction. The user gets the existing 500 and no session.
   Disposition: accepted. The claims come from a signed ERP token, so a client cannot send them. The flow doc defines this outcome (flow.md → Login write, step 6: roll back all rows, no partial login). The rollback is proven by `start-session.test.ts`. A later ERP-side rule can forbid blank names.
2. **F2: `department.service.ts` and `person.service.ts` — `contains` search has no trigram index (S22).**
   Risk: a slow scan. Disposition: accepted. The tables are bounded by the number of ERP divisions and employees. `take` has a maximum of 100 and `search` a maximum of 100 characters. Only the IT Admin and `is_system` can call it.

### Note
3. **F3: `department.controller.ts` — the activity description holds the slug from the path (S26).**
   The slug reaches the log only after the service found a department with that slug, so it is an ERP division slug and not free input. The description is not a header or a log message template. No change.

## Coverage (owasp.md)
- Idempotency: n/a. `PATCH /departments/:slug` sets one text field to a value. A repeat gives the same state and writes one more `UPDATE` row. No stock, money, or document. The login directory write is an upsert, so a replay changes nothing (AB4, `person-directory.test.ts`).
- Race conditions: found and handled. Parallel first logins of one `sub` (AB4) and of one new slug (AB6) use `ON CONFLICT` and are tested with parallel calls. Out-of-order logins (AB5) use `WHERE last_login_at <= EXCLUDED` and are proven by a mutation (removing the guard fails the AB5 test). Parallel renames: last write wins on one field, accepted (no invariant).
- N+1: not found. `listPersons` runs 4 statements for any page size (list, count, one batched department read, one grouped ticket count); `person.service.test.ts` counts the SQL statements. `listDepartments` runs 2.
- A01 Access control / API1 / API5 / API7: not found. Every `/api/app/departments` and `/persons` registration starts with `requirePerm(roleItAdmin)`. `/me` reads only the own session. `is_system` passes by the existing bypass (N3) and is tested. The role never comes from the client (AB1: 422 for `role`, `division`, `slug` in the body).
- A02 Misconfiguration / API8: not found. No new env variable, CORS, or header change.
- A03 Supply chain: n/a. No dependency changed (`bun audit` not required).
- A04 Cryptography: n/a. No token, hash, or secret added.
- A05 Injection: not found. The two raw statements in `person-directory.ts` are tagged templates with bound values. The timestamp is bound as an ISO string cast to `timestamp`. `search`, `department`, and the slug go through Prisma filters. No `$queryRawUnsafe`.
- A06 Insecure design / API6: not found. The directory write has one caller. Role derivation is one pure function and is never stored. The DB holds the CHECK, UNIQUE, and RESTRICT constraints (D13), proven by `directory-tables.migration.test.ts`.
- A07 Authentication / API2: not found. The login keeps its checks (state, PKCE, nonce, signature). The directory write sits inside the same transaction as the session, so no session exists without its row when the person holds a key (BR4).
- A08 Data integrity: not found. Login transaction order is `departments`, then `persons`, then `sso_sessions` (single lock order). Rollback is tested.
- A09 Logging and alerting: not found. `PATCH` writes an `UPDATE` activity row with the session email, after the service succeeds. The login keeps its `LOGIN` row. No secret in the descriptions.
- A10 Exceptional conditions: found, accepted (F1). Prisma errors map to `NotFoundError` for an unknown slug (P2025). The login failure path is the documented 500.
- API3 Object properties: not found. A person item names no `sub`, key flag, or permission list; a test checks the exact key set and that the body holds no `sub`. A department item names four fields. Request bodies are strict and name `display_name` only.
- API4 Resource consumption: found, accepted (F2). `take` is at most 100, `search` at most 100, the order is fixed, and no export exists.
- API9 Inventory: not found. Four endpoints are in `docs/modules/department/api.md`. The Postman update belongs to ARC (plan N10).
- API10 Third-party APIs: n/a. The change adds no outbound call.

## Checked, no issue
- Authorization: 3 gated routes with 401 and 403 tests (403 tokens have `is_system: false`); 1 self-service route with 401 and own-session tests; 1 SSO protocol route unchanged in its credential checks.
- SQL: tagged templates only; no dynamic sort; fixed order with an `id` tie-break.
- Input: strict query, param, and body schemas from `@ticketing/shared`; no `z.coerce`; no `c.req.json()`.
- Data exposure: responses are mapped DTOs; errors come from `errorHandler`.
- Fraud and integrity: no money, stock, or document. The person row is written only by the login; no endpoint writes or deletes a person (BR4, BR13).
- Organization scope (S09): the change adds no tenant boundary and claims no isolation between deployments.

## Abuse-case walk (the one mutating endpoint)

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| PATCH /api/app/departments/:slug | ok (422 for extra keys; the slug comes from the path and the row must exist) | ok (same end state) | ok (403 ×3, name unchanged) | n/a (no owner scope; one global resource of the IT Admin) | n/a | n/a | n/a (text only, trimmed, 200 characters at most) |

## Abuse cases of the module (README)

| Case | Evidence |
|---|---|
| AB1 self-escalation | `department.route.test.ts` 422 for `role`, `division`, `slug`; person query 422 for an unknown key |
| AB2 cross-role endpoint call | 403 ×3 on both endpoints with the data unchanged |
| AB3 directory scraping | `person.route.test.ts`: 403 and no person data in the body |
| AB4 parallel first login | `person-directory.test.ts` (3 parallel calls) |
| AB5 out-of-order login | `person-directory.test.ts` (mutation check) |
| AB6 parallel department creation | `person-directory.test.ts` (4 parallel calls) |
| AB7 stale staff | accepted limit (known, Q12); AC21 shows each row's date |
| AB8 wrong grant in ERP | accepted limit (operational) |

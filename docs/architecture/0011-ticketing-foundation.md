# 0011 Ticketing foundation (rename from the DRP foundation)

Status: Accepted (2026-12-16, branch `refactor/rename-drp-to-ticketing`, plan approved at `cd2ea18`). Supersedes the naming
parts of 0007 (package scope, permission prefix, cookie names, client id) and its statement that a
new permission key needs an ERP release: ERP now takes the keys from a manifest file (ERP ADR 0006,
items 10–13). The ERP SSO login model of 0007 stays.

## Context

Ticketing starts from a copy of the DRP foundation (`drp-mwsh`, 2026-12-16), because DRP
already signs in through the ERP-FLAMBOYAN OIDC provider (ERP ADR 0006). The copy keeps the
DRP names and four DRP business modules that read ERP data: `fg-grouping`, `finished-goods`,
`outlet`, and `warehouse`. Ticketing does not need them (`docs/product-context.md`).

ERP derives the prefix of the satellite permission keys from the SSO client code: the access
key is `sso:<code>:access`, and the catalog keys start with `<code>:` (ERP ADR 0006, items 8
and 10). The client code of Ticketing is `ticketing`.

## Decision

1. Package scope: `@drp/shared`, `@drp/api`, `@drp/web` → `@ticketing/shared`,
   `@ticketing/api`, `@ticketing/web`. Root package `drp` → `ticketing`.
2. Permission keys: prefix `drp:` → `ticketing:`; catalog group and property access
   `PERMISSIONS.drp` → `PERMISSIONS.ticketing`. The keys of the four removed modules are deleted.
   Ticketing produces the ERP permission manifest (`format: 1`, `app: "ticketing"`) from the
   catalog, the levels, and the dependencies in `packages/shared/src/rbac/`, as the file
   `docs/integration/ticketing-permissions.json`. The file never lists `sso:ticketing:access`;
   ERP sets that key itself.
   Each kept catalog leaf gets a `group` (`Log Aktivitas`, `Integrasi`), because ERP requires it
   in the manifest.
3. Runtime names: SSO client id `ticketing`, refresh cookie `TICKETING-REFRESH-TOKEN`, SSO login
   cookie `TICKETING-SSO-LOGIN`, BullMQ key prefix `ticketing` (amends 0009), `APP_NAME` default
   `Ticketing`, brand fallback and web app manifest name `Ticketing` (amends 0004), browser storage
   keys `ticketing.sidebar.collapsed` and `ticketing.sso.attempts`, print channel `ticketing-print:`.
   The default `ERP_OIDC_REDIRECT_URI` is the API origin (`http://localhost:4000/api/auth/sso/callback`).
4. Databases: `ticketing` (development), `ticketing_test` (test), `ticketing_shadow`; CI user
   `ticketing`. The test-environment guard (`assertTestEnvironment`, which the test preload calls
   before it resets tables and Redis) accepts only `ticketing…_test` names. The migration
   `20261117090000_drp_baseline` keeps its name: it is the applied identity of the baseline.
5. Removed: the four DRP business modules in `packages/shared`, `apps/api`, and `apps/web`;
   `apps/api/src/lib/erp-integration-client.ts` and the `ERP_INTEGRATION_*` environment
   variables, which only those modules used.
6. Kept: the foundation modules `auth` (SSO), `me`, `activity-log`, `integration-client`, and
   `dashboard`; the integration API auth; the list and detail primitives that lose their callers
   (`packages/shared/src/lib/list-query.ts`, `apps/web/src/lib/list-page.ts`,
   `apps/web/src/lib/detail-page.ts`), because the ticket screens need them.
7. Bun pin: `bun@1.4.5`, the version of ERP-FLAMBOYAN.
8. Historical records (ADRs 0001–0010, the lessons index, review records, the baseline
   migration name) keep their DRP wording. Living docs, skills, and agent docs use the new names.
9. Isolation from DRP on one host: Ticketing uses its own Redis database index (development and
   test) and its own `PASETO_LOCAL_KEY`. Keys without the BullMQ prefix
   (`session:active:<id>`, `integration:auth-registry:<gen>`) are isolated by the index, because
   BullMQ refuses an ioredis `keyPrefix`. `REDIS_DB` has no default, so a missing value stops
   the start instead of falling back to index 0; CI sets it explicitly. DRP and Ticketing must use
   different indexes.

```mermaid
flowchart LR
  subgraph ERP["ERP-FLAMBOYAN"]
    OIDC["OIDC provider<br/>client: ticketing"]
    CAT["Permission catalog<br/>ticketing:*"]
  end
  subgraph T["Ticketing monorepo"]
    WEB["@ticketing/web<br/>TanStack Start"]
    API["@ticketing/api<br/>Hono + Prisma"]
    SH["@ticketing/shared<br/>Zod contract + PERMISSIONS.ticketing"]
    WK["worker<br/>BullMQ prefix ticketing"]
  end
  PG[("PostgreSQL<br/>ticketing")]
  RD[("Redis")]
  WEB -->|"/api, cookie TICKETING-REFRESH-TOKEN"| API
  WEB --> SH
  API --> SH
  API --> PG
  API --> RD
  WK --> RD
  API -->|"authorization code + PKCE"| OIDC
  OIDC -->|"ID token: app_permissions"| API
  CAT -.-> OIDC
```

Removed in this change (no edge remains): `fg-grouping`, `finished-goods`, `outlet`,
`warehouse`, and the ERP Integration API client.

## Consequences

- A Ticketing session needs an ERP `IntegrationClient` with the code `ticketing` and its
  redirect, post-logout, launch, and back-channel URLs (`docs/modules/auth/flow.md` →
  Configuration). The ERP admin creates it and uploads the Ticketing manifest file. No ERP code
  changes.
- Two satellite apps on one host never share a cookie name, a Redis database index, or a PASETO
  key.
- A DRP session cookie, a DRP Redis key, or a DRP database never works with Ticketing. No data
  moves: Ticketing starts with empty databases.
- Skills and docs that named `@drp/*` now name `@ticketing/*`. ADRs 0001–0010 still say DRP;
  read them as the history of this code base.

## Revisit when

- Ticketing needs ERP master data (for example division names): restore an ERP Integration API
  client from `drp-mwsh` in a planned change.

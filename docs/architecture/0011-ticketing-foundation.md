# 0011 Ticketing foundation (rename from the DRP foundation)

Status: Proposed (2026-12-16, branch `refactor/rename-drp-to-ticketing`). Supersedes the naming
parts of 0007 (package scope, permission prefix, cookie name, client id). The ERP SSO model of
0007 stays.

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
2. Permission keys: prefix `drp:` → `ticketing:`, registry namespace `PERMISSIONS.DRP` →
   `PERMISSIONS.TICKETING`. The keys of the four removed modules are deleted.
3. Runtime names: SSO client id `ticketing`, refresh cookie `TICKETING-REFRESH-TOKEN`, BullMQ
   key prefix `ticketing` (amends 0009), `APP_NAME` default `Ticketing`, brand fallback
   `Ticketing` (amends 0004), sidebar storage key `ticketing.sidebar.collapsed`.
4. Databases: `ticketing` (development), `ticketing_test` (test), `ticketing_shadow`; CI user
   `ticketing`. The test-environment guard accepts only `ticketing…_test` names.
5. Removed: the four DRP business modules in `packages/shared`, `apps/api`, and `apps/web`;
   `apps/api/src/lib/erp-integration-client.ts` and the `ERP_INTEGRATION_*` environment
   variables, which only those modules used.
6. Kept: the foundation modules `auth` (SSO), `me`, `activity-log`, `integration-client`, and
   `dashboard`; the integration API auth; `packages/shared/src/lib/list-query.ts`, because the
   ticket list needs a paged list query.
7. Bun pin: `bun@1.4.5`, the version of ERP-FLAMBOYAN.
8. Historical records (ADRs 0001–0010, the lessons index) keep their DRP wording. Living docs,
   skills, and agent docs use the new names.

```mermaid
flowchart LR
  subgraph ERP["ERP-FLAMBOYAN"]
    OIDC["OIDC provider<br/>client: ticketing"]
    CAT["Permission catalog<br/>ticketing:*"]
  end
  subgraph T["Ticketing monorepo"]
    WEB["@ticketing/web<br/>TanStack Start"]
    API["@ticketing/api<br/>Hono + Prisma"]
    SH["@ticketing/shared<br/>Zod contract + PERMISSIONS.TICKETING"]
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

- A Ticketing session needs an ERP `IntegrationClient` with the code `ticketing`, its redirect
  URI, and a permission manifest with the `ticketing:` keys. The ERP admin does this; no ERP
  code changes.
- A DRP session cookie, a DRP Redis key, or a DRP database never works with Ticketing. No data
  moves: Ticketing starts with empty databases.
- Skills and docs that named `@drp/*` now name `@ticketing/*`. ADRs 0001–0010 still say DRP;
  read them as the history of this code base.

## Revisit when

- Ticketing needs ERP master data (for example division names): restore an ERP Integration API
  client from `drp-mwsh` in a planned change.

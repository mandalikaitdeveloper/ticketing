# Modules

One folder per module, for the backend and the frontend together. Rules and templates:
`.agents/skills/module-documentation/`. Product vocabulary: `docs/product-context.md`.

Ticketing starts from the DRP foundation (`docs/architecture/0007-drp-foundation.md`), renamed by ADR 0011 (`docs/architecture/0011-ticketing-foundation.md`). A new module, or the next
change to a kept module, writes `docs/modules/<module>/` with `module-documentation`.

| Module | Status | Purpose | Docs |
|---|---|---|---|
| `auth` | implemented | SSO session with ERP-FLAMBOYAN: login, callback, refresh, logout, back-channel logout, `GET /api/app/me` | [`auth/`](auth/README.md) |
| `department` | planned | Access from ERP per-action keys (the S1 roles are replaced by [`rbac`](rbac/README.md)), the local person directory, departments per ERP division, the initial categories (slice S1) | [`department/`](department/README.md) |
| `ticket` | planned | Tickets of the Requester: create with an idempotency key, own list, detail with history, edit and cancel while `new`, the status validator and the version (slice S2) | [`ticket/`](ticket/README.md) |
| `rbac` | implemented | Per-action and data-scope permission keys that replace the three role keys; ERP Jabatan presets equal to FRM-IT-03 §IV; key snapshot of the person directory (Rev.01 §2 row 6, gap C6) | [`rbac/`](rbac/README.md) |
| `dashboard` | implemented | Home page and dashboard navigation: `/` opens Dasbor IT first, then the ticket page of the keys, then the first sidebar destination; no greeting page | [`dashboard/`](dashboard/README.md) |
| `finished-goods`, `warehouse`, `outlet`, `fg-grouping` | removed | ERP catalog reads of the DRP foundation, removed by ADR 0011 | – |

The foundation modules `activity-log` and `integration-client` are implemented and have no
module docs yet. Their contract is in `packages/shared/src/` and their routes are in
`apps/api/src/modules/application/`.

Cross-module docs in this folder:

| File | Status | Purpose |
|---|---|---|
| [`navigation.md`](navigation.md) | implemented | Shell menu: sidebar, menu search, and the user menu |

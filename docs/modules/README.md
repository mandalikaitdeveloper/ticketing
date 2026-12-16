# Modules

One folder per module, for the backend and the frontend together. Rules and templates:
`.agents/skills/module-documentation/`. Product vocabulary: `docs/product-context.md`.

DRP starts clean from `docs/architecture/0007-drp-foundation.md`. A new module, or the next
change to a kept module, writes `docs/modules/<module>/` with `module-documentation`.

| Module | Status | Purpose | Docs |
|---|---|---|---|
| `auth` | implemented | SSO session with ERP-FLAMBOYAN: login, callback, refresh, logout, back-channel logout, `GET /api/app/me` | [`auth/`](auth/README.md) |
| `finished-goods` | implemented | Read the ERP-FLAMBOYAN finished goods catalog | [`finished-goods/`](finished-goods/README.md) |
| `warehouse` | implemented | Read the ERP-FLAMBOYAN warehouses (Gudang): list and detail | [`warehouse/`](warehouse/README.md) |
| `outlet` | implemented | Read the ERP-FLAMBOYAN outlets: list and detail, links to Gudang | [`outlet/`](outlet/README.md) |
| `fg-grouping` | implemented | Read the ERP-FLAMBOYAN forecast groups (FG Grouping) as a grouped list, ordered by issuance | [`fg-grouping/`](fg-grouping/README.md) |

The foundation modules `activity-log` and `integration-client` are implemented and have no
module docs yet. Their contract is in `packages/shared/src/` and their routes are in
`apps/api/src/modules/application/`.

Cross-module docs in this folder:

| File | Status | Purpose |
|---|---|---|
| [`navigation.md`](navigation.md) | implemented | Shell menu: sidebar, menu search, and the user menu |

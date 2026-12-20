# Ticketing API Documentation Contract

This file is the index and the minimum rules for the API contract docs of Ticketing. It adds to the
lifecycle in [`docs/ai-development-flow.md`](../../../docs/ai-development-flow.md). It does not
replace the source code or the executable schema.

## When a scope needs docs

Create or update the docs when a scope:

- adds or changes an endpoint, a permission, a DTO, an error, a state transition, or a database
  model;
- hands work from the backend to the frontend; or
- needs a Postman collection for manual checks.

The module docs live in `docs/modules/<module>/` (`api.md`, `data.md`). The files in this folder
are the global contracts:

```text
apps/api/docs/
├── README.md
├── CONVENTIONS.md
├── ERROR_HANDLING.md
├── DATABASE.md
└── postman/ticketing.postman_collection.json
```

Folder names follow the real modules in `apps/api/src/modules/`. The docs stay neutral: a
deployment, an organization, or a customer name is not part of the API contract.

## Source-of-truth order

From the strongest:

1. the running source code and the passing tests;
2. the shared Zod schemas and DTOs in `packages/shared/`;
3. the Prisma schema and the migrations;
4. the module docs in `docs/modules/`;
5. PRD, business flow, and design notes.

When a doc differs from the verified source, mark the mismatch. Fix the doc in the same commit as
the contract change. Do not invent a field or an endpoint. Write `TBD <!-- verify -->` for a
value you cannot verify.

## Contract-first hand-off

The shared contract must be complete, with evidence, before a backend or a frontend consumer is
built. After that hand-off, backend and frontend can run in parallel.

## Global contracts

- [API conventions](./CONVENTIONS.md)
- [Error handling](./ERROR_HANDLING.md)
- [Database map](./DATABASE.md)
- Public health route: `GET /health` answers `{"status":"healthy"}` (200) or the standard error body (503). It shows no IP, uptime, or dependency flag ([ADR 0027](../../../docs/architecture/0027-web-security-headers-and-public-health.md); [deploy](../../../docs/deploy.md))
- [Auth module (SSO session)](../../../docs/modules/auth/README.md)
- [Module-documentation skill](../../../.agents/skills/module-documentation/SKILL.md)

## Modules

| Module | Docs |
|---|---|
| `auth` | [`docs/modules/auth/`](../../../docs/modules/auth/README.md) |
| `me` | [`docs/modules/auth/api.md`](../../../docs/modules/auth/api.md) (`GET /api/app/me`) |
| `activity-log`, `integration-client` | No module docs yet. See the Postman folders and `packages/shared/src/`. |

One Postman collection covers all of Ticketing:
[`postman/ticketing.postman_collection.json`](./postman/ticketing.postman_collection.json). Add folders to it.
Do not create a second collection for the same module.

## Review checklist

- [ ] Path and method match the real route.
- [ ] Permission and status code come from the middleware and the controller.
- [ ] Request and response name the real `@ticketing/shared` schema.
- [ ] Errors and optimistic-lock behavior come from the code, with no new assumption.
- [ ] Test paths and verification commands are listed.
- [ ] Postman holds no credential and no static token.
- [ ] `bun run check:workflow` and the JSON validation pass.

# Ticketing — API

Backend of Ticketing (the IT service desk web app), a satellite app of ERP-FLAMBOYAN. A stateless
REST API on Bun, Hono, and Prisma. Users sign in only through the SSO of ERP-FLAMBOYAN (OpenID
Connect). ERP owns people, divisions, Jabatan, and the Ticketing permission keys (`docs/architecture/0007-drp-foundation.md`, renamed by `docs/architecture/0011-ticketing-foundation.md`).

## Features

- SSO session with ERP-FLAMBOYAN: login, callback, refresh, logout, back-channel logout (`docs/modules/auth/`).
- PASETO v3.local access token and a rotated refresh cookie per 12 h session.
- Permission keys from the ERP ID token, checked by `requirePerm`.
- Activity log, integration client setup, and `GET /api/app/me`.
- Read-only finished goods catalog from ERP-FLAMBOYAN.
- Background work on Redis and BullMQ in a separate worker process.

## Tech stack

| Layer | Technology |
|---|---|
| Runtime | [Bun](https://bun.sh), version pinned in the root `package.json` → `packageManager` |
| Framework | [Hono](https://hono.dev) 4 |
| ORM | [Prisma](https://www.prisma.io) 7 with `@prisma/adapter-pg` |
| Database | PostgreSQL 14 or later |
| Cache and queue | Redis 7 or later, BullMQ |
| Validation | [Zod](https://zod.dev) 4, schemas in `@ticketing/shared` |
| Auth | `openid-client` (OIDC client of ERP), PASETO v3.local |

## Quick start

Run every command from the monorepo root. `AGENTS.md` → Local setup has the full list.

1. Clone the Ticketing repository (its GitHub remote is not set up yet; today `origin` is a local bare repository) and open the monorepo root.
2. Check the Bun version: `bun run check:bun`.
3. Install dependencies: `bun install`.
4. Copy the env file: `cp apps/api/.env.example apps/api/.env`. Fill the database, Redis, `PASETO_LOCAL_KEY`, and `ERP_OIDC_*` values.
5. Migrate the database: `(cd apps/api && bunx prisma migrate deploy && bunx prisma generate)`.
6. Start the API and the worker: `bun run --cwd apps/api dev`. The API listens on `http://localhost:4000`.

A session needs a running ERP-FLAMBOYAN with the SSO client `ticketing`. Ticketing has no local login and no seed.

Ticketing calls no ERP Integration API: the catalog modules and `ERP_INTEGRATION_*` of the DRP foundation are removed (ADR 0011).

## Project structure

```text
src/
├── config/        # env, prisma, redis, queue names
├── lib/           # business-agnostic helpers (paseto, errors, api.response, logger)
├── middleware/    # authenticate, requirePerm, rate limit, error handler
├── modules/
│   ├── application/   # activity-log, integration-client, me
│   ├── auth/          # SSO session: login, callback, refresh, logout, back-channel logout
│   └── integration/   # server-to-server integration API (auth only)
├── queues/        # shared BullMQ processors
├── test/          # bun test suites, arch, conventions, migration
├── app.ts         # Hono app and route registration
├── server.ts      # HTTP server entry point
└── worker.ts      # worker entry point
```

## Commands

| Command | Description |
|---|---|
| `bun run dev` | Start the API and the worker with hot reload |
| `bun run start` | Start the API |
| `bun run worker` | Start the worker |
| `bun run gate` | Conventions, architecture tests, and typecheck |
| `bun run test` | Serial test suite against the test database (`.env.test`) |
| `bun run test:setup` | Migrate the test database |
| `bun run test:migration` | Migration contract tests |
| `bun run postman:validate` | Validate the Postman collection |
| `bun run integration:seed-client` | Create an integration client for local work |

## Documentation

- [API docs index](docs/README.md)
- [Auth module: SSO session](../../docs/modules/auth/README.md)
- [Product context](../../docs/product-context.md)

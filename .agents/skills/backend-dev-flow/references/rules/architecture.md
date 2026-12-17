# Rules A and E — Architecture and Errors

## A01 — Module layout

```
apps/api/src/modules/application/<feature>/
├─ <feature>.schema.ts       # export * from "@ticketing/shared/<path>/<feature>.schema" (+ BE-internal schemas)
├─ <feature>.service.ts      # business rules + every Prisma call; functional exports
├─ <feature>.controller.ts   # thin handlers: getValidated → service → logActivity → sendSuccess
├─ <feature>.route.ts        # new Hono<{ Variables: { user: RequestUser } }>(); requirePerm → validate → handler; export default
├─ <sub-feature>/            # same four files (for example `<feature>/<sub-feature>/`; no Ticketing reference yet)
├─ import/                   # optional import pipeline (`import-pipeline` skill)
│  ├─ import.{schema,service,controller,route}.ts
│  ├─ queue/<feature>-import.{queue,worker}.ts
│  └─ bulk/bulk.upsert.ts
├─ sheet/                    # optional Google Sheets mirror (`sheet-sync` skill)
└─ internal/                 # optional helpers shared inside the feature: <name>.shared.ts
```

Tests live outside the module, in `apps/api/src/test/<feature>/` (`<feature>.service.test.ts`,
`<feature>.routes.test.ts`).

Rules the checkers enforce:
- **N1** — every file in `src/modules/**` ends in an approved suffix:
  `schema|service|controller|route|routes|shared|utils|worker|queue|upsert|engine`.
  A typo (`user.serivce.ts`) or a rogue layer (`user.repository.ts`) fails.
- **N2** — `*.service.ts`, `*.controller.ts`, `*.schema.ts`, `*.route.ts` exist only under `src/modules/**`.
- **N2b** — no `*.repository.ts` file and no `repositories/` folder (A05).
- **R006** — every `*.route.ts` has `export default`.

A module may add files when one grows too large (a `<feature>.lines.service.ts` style split
with an approved suffix). It must not add a new layer kind (`helpers.ts`, `common.ts`). Code shared by
two or more features goes to `src/lib/` (business-agnostic, A08) or, for wire types, to
`@ticketing/shared`.

## A02 — No cross-feature service import (S1)

A top-level feature is the first folder under `modules/application/`. A service must not import
a file of another top-level feature. `src/test/arch/slices.arch.test.ts` fails on the import.

```ts
// ❌ the replenishment-plan service reaches into the stock-position feature (example names)
import { adjust } from "../../stock-position/stock-position.service.js";

// ✅ the shared primitive lives in lib and both features call it
import { postStockPositionChanges } from "../../../lib/stock-position.js";
```

Inside one top-level feature, sub-features may import each other (a sub-feature may use its
parent feature). Raw SQL or Prisma calls against another feature's tables are allowed by the
tools but need a reason in review: prefer the shared `src/lib/` primitive that owns the
invariant (a `src/lib/` primitive owns the invariant and its lock order). Foreign keys to
another feature's table are allowed.

## A03 — Acyclic imports (C1, C2)

`src/test/arch/dependencies.arch.test.ts` fails on any import cycle in `src/modules/**` or
`src/lib/**`. If A needs B and B needs A:
- move the shared part into `src/lib/` (business-agnostic) or an `internal/*.shared.ts` file
  that both import, or
- turn one direction into a job (`backend-jobs`).

Type-only imports (`import type`) do not create a run-time cycle, but archunit still counts them.

## A04 — Layer responsibilities (L1–L3, D1)

| Layer | Does | Does not |
|---|---|---|
| route | `requirePerm` → `validate(...)` → handler; static paths before `/:slug`; `export default` | Business logic, Prisma |
| controller | `getValidated<T>(c, …)`, actor email from `c.get("user")`, one service call, `logActivity`, `sendSuccess` | Business `if`s, Prisma, loops over data, transactions |
| service | Business rules, transactions, locks, raw SQL, mapping rows to DTOs, enqueueing jobs | Import `hono` or `Context`, know HTTP status codes except through `AppError` classes |
| schema | Re-export of `@ticketing/shared`; BE-internal job payload and sanitizer schemas | Import service, controller, route, or `config/prisma` |

Checker rules: L1 schema ↛ service/controller/route; L2 service ↛ controller/route;
L3 controller ↛ route; D1 controller/route/schema ↛ `config/prisma.ts`.
Limit: archunit sees internal imports only. "Service imports `hono`" is a review check.

```ts
// ❌ transport leaks into the domain
export const getDetail = async (c: Context) => prisma.distributionCenter.findUnique({ where: { slug: c.req.param("slug") } });

// ✅
export const detail = async (slug: string): Promise<ResponseDistributionCenterDTO> => { ... };
```

## A05 — The service is the data-access layer

Ticketing has no repository layer (N2b). A service:
- exports functions, never a static class: `export const create = async (data, actorEmail) => {…}`;
- keeps shared query pieces as module-private helpers: `const standardIncludes = {…} as const`,
  `buildReportWhere(query)`, `mapResponse(row)`;
- takes `db: Prisma.TransactionClient = prisma` when a caller may pass its transaction
  (`resolveExportRows(query, ids, db = prisma)`); inside a `$transaction` callback, R011
  rejects a call that omits `tx` or passes the global `prisma`;
- maps rows to the `Response<F>DTO` before it returns (H04); converts `Decimal` deliberately.

## A06 — Wiring

| Singleton | File |
|---|---|
| `prisma`, `advisoryLockPrisma` | `src/config/prisma.ts` (Prisma 7 + `@prisma/adapter-pg` on a `pg` Pool) |
| `redisClient` | `src/config/redis.ts` (ioredis) |
| `bullConnection`, `QUEUES` | `src/config/queue.ts` |
| `env`, `corsConfig` | `src/config/env.ts` (envalid) |
| `logger` | `src/lib/logger.ts` |

Mount a new route in its parent: a sub-feature in the feature's `<feature>.route.ts`
(`parentRoute.route("/<sub>", subRoute)`), a new top-level feature in
`src/modules/application/app.routes.ts`. `app.routes.ts` applies `authenticate` to everything
under `/api/app`. Never mount application routes in `src/app.ts`.

**Exception EX-A06:** `app.routes.ts` also mounts `/persons`, `/tickets/dashboard`,
`/target-defaults`, and `/notifications`. Their URLs stay. `/tickets/dashboard` must mount before
`/tickets/:number`. A new sub-feature mounts in its parent route.

## A07 — No single-implementation abstractions

An interface plus one class for every service adds indirection and buys nothing: there is one
database and tests use the real one (T04). External IO lives in a small `src/lib/` module with
plain functions or one client class (`src/lib/<name>.ts`; no Ticketing reference yet). Tests replace it with `spyOn` (`backend-testing` →
`references/external-io.md`).

An interface is allowed when two or more implementations exist in production code. A test double
is not a second implementation. `docs/architecture/0005-dependency-direction.md` maps each DI and
DIP term (port, adapter, composition root, unit of work) to the form this repo uses.

## A08 — `src/lib/` stays business-agnostic (B1)

`src/lib/**` never imports `src/modules/**`. A lib helper takes plain values and returns plain
values. Business rules belong in a service.

```ts
// ❌ lib calls a feature service
import { detail } from "../modules/application/user/user.service.js";
export const formatUserName = async (id: string) => `User: ${(await detail(id)).name}`;

// ✅ lib is generic; the service applies it
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
```

Domain primitives that several features share and that hold no feature knowledge (a guarded
stock-position update, a distribution-center code builder) are allowed in `src/lib/`.

## E01 — `AppError` subclasses with a stable code

`src/lib/errors.ts` defines the only error types a service throws for a client-visible case:

| Class | Status | Default code |
|---|---|---|
| `BadRequestError` | 400 | `BAD_REQUEST` |
| `UnauthorizedError` | 401 | `UNAUTHORIZED` |
| `ForbiddenError` | 403 | `FORBIDDEN` |
| `NotFoundError` | 404 | `NOT_FOUND` |
| `ConflictError` | 409 | `CONFLICT` |
| `PayloadTooLargeError` | 413 | `PAYLOAD_TOO_LARGE` |
| `ValidationError` | 422 (or the status passed to `validate`) | `VALIDATION_ERROR` + `details` |
| `TooManyRequestsError` | 429 | `TOO_MANY_REQUESTS` |
| `ImageProcessError` | 500 | `IMAGE_PROCESS_ERROR` |
| `StorageError` | 502 | `STORAGE_ERROR` |
| `ServiceUnavailableError` | 503 (+ `Retry-After`) | `SERVICE_UNAVAILABLE` |

Pass a specific `code` for every business case the frontend must tell apart:
`new ConflictError("Versi dokumen sudah berubah, muat ulang data", "STALE_VERSION")`.
**Exception EX-E01:** the back-channel logout handler uses the OIDC protocol code
`invalid_request` (lower case). No other error does. The
message is Indonesian and safe to show. Keep repeated errors in a module-private factory
(`const staleVersion = () => new ConflictError(…, "STALE_VERSION")`).

## E02 — Map only what you expect

```ts
// ❌ every Prisma failure becomes "duplicate"
catch (err) { throw new BadRequestError("Nama sudah digunakan"); }

// ✅ map the known codes, rethrow the rest (becomes a logged 500)
catch (err: unknown) {
    if (isPrismaUniqueErrorOn(err, "code")) throw new BadRequestError("Kode Pusat Distribusi sudah digunakan");
    if (isPrismaNotFoundError(err)) throw new NotFoundError("Pusat Distribusi tidak ditemukan");
    throw err;
}
```

## E03 — Constraint violations become business errors (R007)

Do not check with a read and then write: another request can write between the two statements
(TOCTOU). Let the constraint decide, catch, and map. `src/lib/prisma-errors.ts` provides
`isPrismaUniqueError`, `isPrismaUniqueErrorOn(err, field)`, `isPrismaNotFoundError` (P2025),
`isPrismaForeignKeyError` (P2003), `isPrismaTransactionStartTimeout` (P2028 pool wait), and
`isPrismaSerializationError` (P2034/P2028).

Project standard: a duplicate (P2002) is **400** with a business message; a lock conflict, a
foreign-key RESTRICT with children, a state or version conflict is **409**. R007 warns on a
single `update`/`delete`/`upsert` with no try/catch; decide per call whether the default 500 is
acceptable.

## E04 — Do not leak internals

`errorHandler` (`src/middleware/error.handler.ts`) logs an unknown error once, with the stack
outside production, and returns `500 INTERNAL_SERVER_ERROR` with a generic message. Never put a
Prisma message, a file path, or a stack trace in an `AppError` message. Never throw a 500 by hand.

## E05 — Plain `Error` stays at the edges

A plain `Error` thrown from a service becomes a 500. Use it only where no client waits: bootstrap
(`src/server.ts`), workers (a failed job; BullMQ retries it), and invariant breaks that mean a bug.

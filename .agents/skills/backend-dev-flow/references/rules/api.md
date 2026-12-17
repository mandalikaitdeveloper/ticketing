# Rules H — HTTP and API Contract

The API contract flows one way: Prisma model → `@ticketing/shared` zod schemas and DTOs
(`packages/shared/src/<path>/<feature>.schema.ts`) → BE re-export + `validate(...)` → Hono route
types (`apps/api/src/rpc.ts`, exported as `@ticketing/api/client`). `apps/web` types against the
`@ticketing/shared` DTOs and calls the API with `apiFetch`; it does not wait for the route types (flow
§6.2). The frontend imports
the same schema. A field that is not in the shared schema does not exist for the frontend.

## H01 — The contract lives in `@ticketing/shared` (R005)

```ts
// packages/shared/src/distribution-center/distribution-center.schema.ts — the only definition (example name: Ticketing has no such module yet;
// real files: packages/shared/src/activity-log/activity-log.schema.ts, packages/shared/src/me/me.schema.ts)
export const RequestDistributionCenterSchema = z.object({ name: z.string().trim().min(1).max(100), status: z.enum(DistributionCenterStatus).default("ACTIVE"), /* ... */ });
export type RequestDistributionCenterDTO = z.input<typeof RequestDistributionCenterSchema>;

export const ResponseDistributionCenterSchema = z.object({ code: z.string(), slug: z.string(), deleted_at: zDate.nullable(), created_at: zDate, /* ... */ });
export type ResponseDistributionCenterDTO = z.infer<typeof ResponseDistributionCenterSchema>;

export const QueryDistributionCenterSchema = z.object({ page: zQueryNumber.pipe(z.number().int().positive()).default(1).optional(), /* ... */ });
export type QueryDistributionCenterDTO = z.infer<typeof QueryDistributionCenterSchema>;

export const ParamDistributionCenterSchema = z.object({ slug: z.string().trim().min(1) });
export type ParamDistributionCenterDTO = z.infer<typeof ParamDistributionCenterSchema>;
```

```ts
// apps/api/src/modules/application/distribution-center/distribution-center.schema.ts — re-export only
export * from "@ticketing/shared/distribution-center/distribution-center.schema";
// + BE-internal schemas only: job payloads, CSV sanitizers, export column constants
```

- `<path>` mirrors the BE module tree without `application/` (`<module>/import/import.schema.ts`).
- A BE schema file that declares a wire `z.object` for Request/Response/Query/Param is a violation.
- Export base pairs only: `Request<F>Schema` + `Request<F>DTO`, `Response<F>…`, `Query<F>…`,
  `Param<F>…`. R005 fails when an `XSchema` has no `XDTO`.
- **Iron Law:** no derived exports (`RequestCreate*`, `RequestUpdate*`, a named
  `type RequestUpdateXDTO = Partial<…>`). The consumer derives inline:
  `validate("json", RequestDistributionCenterSchema.partial())` in the route,
  `data: Partial<RequestDistributionCenterDTO>` in the service signature.
- DTO helpers: `z.input<>` for JSON Request DTOs; `z.infer<>` for Query, Param, and Response DTOs.
- Read-only modules export only Query + Response. Do not export dead Request or Param schemas.
- A paginated list returns `PaginatedResponse<Response<F>DTO, Query<F>DTO>` from `@ticketing/shared`.
  No `ResponseList<F>Schema`.
- A non-paginated option or lookup returns an array of one shared item DTO. A projection gets its
  own `Response<F>OptionSchema` + DTO. No `{ items }` wrapper, no `…OptionListSchema`.
- Param DTOs are used by the route only. Services take plain `string`/`number` ids.
- Enums come from `@ticketing/shared/enums` (`z.enum(DistributionCenterStatus)`), never inline arrays and never
  `@prisma/client`.
- **Exception EX-H01** (`rules.md` → Named exceptions): the shared files that exist on 2026-12-18
  keep request schemas per action, `Response<F>ListSchema`, `{ items }` option wrappers, and
  `z.input` on the holiday Query DTO.
  Reason: a change breaks `apps/web` (H06). R005 does not catch these names: its regex is
  `^(RequestCreate|RequestUpdate)`. A new module follows the rules above.

## H02 — Validated, strict request bodies (R009, BSEC002)

```ts
distributionCenterRoute.post("/", requirePerm(PERMISSIONS.distributionCenterWrite.key), validate("json", RequestDistributionCenterSchema), createHandler);

export const createHandler = async (c: Context) => {
    const body = getValidated<RequestDistributionCenterDTO>(c, "json");   // never c.req.json() or c.get(...) as any
    // ...
};
```

- `validate(target, schema, statusCode = 422)` (`src/lib/validator.ts`) runs `safeParse` before the
  handler and throws `ValidationError` with the zod `issues` as `details`.
- **No `z.coerce.*`** anywhere in production TS (R009 in `apps/api` and `packages/shared`, F007 in
  `apps/web`). JSON bodies use strict `z.number()`/`z.boolean()`; the frontend form converts strings
  before the request.
- `z.object` strips unknown keys. A field that the server computes (price, total, status, actor)
  is simply not in the Request schema, so a client value never reaches the service (S10). Use
  `.strict()` when the client must get a 422 for an extra field (the report request schema does).
- Business rules that need the database (uniqueness, state transitions) belong in the service,
  not in a zod `refine`.

## H03 — Typed path and query

```ts
distributionCenterRoute.get("/:slug", requirePerm(PERMISSIONS.distributionCenterRead.key), validate("param", ParamDistributionCenterSchema), detailHandler);
distributionCenterRoute.get("/", requirePerm(PERMISSIONS.distributionCenterRead.key), validate("query", QueryDistributionCenterSchema), listHandler);
```

- URL values arrive as strings. Use the shared boundary helpers from
  `packages/shared/src/lib/boundary.ts`: `zQueryNumber.pipe(z.number().int().positive())`,
  `zQueryBool`, and `zDate` for wire dates. Never write `transform(Number)` by hand.
- Put range rules in the schema (`max(100)` on `take`) so the 422 names the field.
- Never read `c.req.param()` or `c.req.query()` in a controller.

## H04 — DTOs only

The service maps each row to the Response DTO (`mapResponse(row)`). A raw Prisma row exposes
internal columns (`id`, `password_hash`, `updated_by`) and ties the contract to the table.

Response conventions:
- Field names are `snake_case`, the same as the Prisma fields.
- Dates are `zDate` in the schema: native `Date` in the service, ISO string on the wire.
- No credential or token field in any schema (`password_hash`, `refresh_token`, `access_token`): BSEC004.
- An RBAC-gated field is removed in the controller with `hasPerm(c, key)` before `sendSuccess`.
- Check a new DTO in a test: `expect(ResponseDistributionCenterSchema.safeParse(res).success).toBe(true)`.

## H05 — Status codes and envelopes (R004)

Success envelope: `sendSuccess(c, data, status)` → `{ "status": "success", "data": … }`.
File download: `csvResponse(buffer, filename)` → `text/csv; charset=utf-8` + attachment.
Error envelope (`errorHandler`): `{ success: false, error, message, code, details?, requestId }`.
Never return raw `c.json(...)` from a controller.

| Situation | Status |
|---|---|
| Read, update, domain action, soft delete, restore | 200 |
| Create | 201 + the created DTO |
| Import preview stored in the cache | 201 |
| Job enqueued (import execute, resync, planning run) | 202 + job id |
| Business rule violation, duplicate key (P2002, project standard), invalid state for a simple rule | 400 |
| No or invalid token, inactive account record missing | 401 |
| Missing permission, inactive account, protected role, self-action | 403 |
| Entity missing or out of scope | 404 |
| Lock conflict (Redis `SET NX`), FK RESTRICT with children, version or state conflict, idempotency conflict | 409 |
| File or row count over the limit, body over `bodyLimit` | 413 |
| zod validation failed (`validate`) | 422 `VALIDATION_ERROR` with `details` |
| Rate limit | 429 |
| Feature switched off, dependency down | 503 |
| Unexpected failure | 500 `INTERNAL_SERVER_ERROR`, generic message |

**Exception EX-H05:** `category` and `holiday` answer a duplicate name or date with 409, as their
module docs state (`CATEGORY_NAME_TAKEN`, `HOLIDAY_DATE_TAKEN`). Other modules keep 400.

The frontend switches on `code`. A new business case gets its own code.

## H06 — Breaking changes

Breaking: remove or rename a response field, add a required request field, change a type,
change a path or method, change the meaning of a status code or an error `code`.
- Tell the user before you make a breaking change.
- Run `bunx turbo run typecheck --filter=@ticketing/web` (it builds `@ticketing/api` first, so the web
  typecheck sees the new route types and shared schemas) and fix `apps/web` in the same change.
- Safe: add an optional response field, add an optional request field, add an endpoint.

## H07 — Commit the contract together

The contract-lock commit (`docs/ai-development-flow.md` §6.2) holds the Prisma migration (only when the
schema changes; else the plan records the inspected model), the `@ticketing/shared` schemas, enums, and permission keys, with `bun run --cwd packages/shared gate`,
`bun run check:parity`, and `bunx turbo run typecheck --filter=@ticketing/api --filter=@ticketing/web` green.
The frontend track starts from that commit. The BE re-export and each route land with their real
handler; never register a placeholder route. `bun run check:parity` (enum parity) is green at the
lock. Module parity needs the backend `*.route.ts`, so `bun scripts/check-parity.ts --strict` fails
(exit 1) in the `fe` worktree until the `be` track merges; run `bun run check:parity` there. It must be green after the merge
(`orchestrator` O7, `branch-finish` §2): shared enums equal Prisma enums, and each frontend feature
has a backend module.

## URL conventions

- Prefixes: `/api/app/<module>` (user token: `authenticate` in
  `app.routes.ts`), `/api/auth/*` (public SSO auth), `/api/integration/v1/*` (API-key clients).
- Path segments are kebab-case (`/activity-logs`, `/integration-clients`). Follow the neighbor
  module when the parent already uses another form.
- Items are addressed by `slug` (`/:slug`); internal numeric or uuid ids stay internal unless
  the module already uses them (`/:id` in master data).
- Collection: `GET /`, `POST /`. Item: `GET/PUT/PATCH/DELETE /:slug`.
- Domain action: `POST /:slug/<verb>` (`/:slug/restore`, `/:slug/approve`). Prefer an action
  endpoint over `PATCH { status }` so the service owns the transition (D12).
- Register static paths (`/export`, `/trash/clean`, `/report/csv`, sub-routers) **before**
  `/:slug`. Hono matches top-down.
- Sub-resources: one level, for ownership only (`/replenishment-plans/:slug/lines`).

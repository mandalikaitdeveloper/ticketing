# Template 06 — Tests

Two files per feature, in `apps/api/src/test/<feature>/` (outside the module):
- `<feature>.service.test.ts` — business rules against the real test Postgres (T01, T04).
- `<feature>.routes.test.ts` — the HTTP flow through `app.request()`: middleware, validation,
  permission, controller, service, envelope (T02).

Both run under `bun test` with `src/test/preload.ts` (reset database and Redis before and after
the run). Import from `bun:test`. Run one file with
`cd apps/api && NODE_ENV=test bun test --serial src/test/distribution-center/distribution-center.service.test.ts`.

## `src/test/distribution-center/distribution-center.service.test.ts`

```ts
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import prisma from "../../config/prisma.js";
import * as DistributionCenterService from "../../modules/application/distribution-center/distribution-center.service.js";
import { BadRequestError, NotFoundError } from "../../lib/errors.js";
import { ResponseDistributionCenterSchema } from "../../modules/application/distribution-center/distribution-center.schema.js";

const PREFIX = "DC SVC-TEST";                       // unique fixture prefix (T06)
const actor = "test-actor@example.com";

async function cleanup() {
    await prisma.distributionCenter.deleteMany({ where: { name: { startsWith: PREFIX } } });
}
beforeEach(cleanup);
afterEach(cleanup);

describe("DistributionCenterService.create", () => {
    it("creates a distribution center with an upper-case code and the actor as updated_by", async () => {
        const res = await DistributionCenterService.create({ code: "svc-jkt", name: `${PREFIX} Jakarta`, status: "ACTIVE" }, actor);

        expect(res.updated_by).toBe(actor);
        expect(res.code).toBe("SVC-JKT");
        expect(ResponseDistributionCenterSchema.safeParse(res).success).toBe(true);   // contract check (H04)
    });

    it("rejects a duplicate name with BadRequestError", async () => {
        await DistributionCenterService.create({ code: "SVC-A", name: `${PREFIX} Jakarta`, status: "ACTIVE" }, actor);

        await expect(DistributionCenterService.create({ code: "SVC-B", name: `${PREFIX} Jakarta`, status: "ACTIVE" }, actor))
            .rejects.toThrow(BadRequestError);
    });
});

describe("DistributionCenterService.softDelete", () => {
    it("moves the distribution center to the trash and hides it from detail", async () => {
        const created = await DistributionCenterService.create({ code: "SVC-T", name: `${PREFIX} Trash`, status: "ACTIVE" }, actor);

        await DistributionCenterService.softDelete(created.slug, actor);

        await expect(DistributionCenterService.detail(created.slug)).rejects.toThrow(NotFoundError);
    });

    it("rejects a second delete of the same distribution center", async () => {
        const created = await DistributionCenterService.create({ code: "SVC-W", name: `${PREFIX} Twice`, status: "ACTIVE" }, actor);
        await DistributionCenterService.softDelete(created.slug, actor);

        await expect(DistributionCenterService.softDelete(created.slug, actor)).rejects.toMatchObject({ statusCode: 400 });
    });

    it("parallel deletes trash the distribution center once", async () => {               // T07
        const created = await DistributionCenterService.create({ code: "SVC-R", name: `${PREFIX} Race`, status: "ACTIVE" }, actor);

        const results = await Promise.allSettled(Array.from({ length: 10 }, () => DistributionCenterService.softDelete(created.slug, actor)));

        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((r) => r.status === "rejected")).toHaveLength(9);
    });
});
```

Per service function: success + every error it throws (T01). For a document service, add the
T07 race (Pattern B with a held row lock when order matters), the T08 idempotency tests, and one
test per abuse-case row (T11) — `backend-testing` → `references/integrity.md`. A real Ticketing service
test to copy for structure: `src/test/integration-client/integration-client.service.test.ts`.

## `src/test/distribution-center/distribution-center.routes.test.ts`

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { getAllPermissions } from "../../lib/permissions.js";
import { createSessionToken } from "../helpers/session.js";

const ALL_PERMS = getAllPermissions().map((p) => p.key);
let superToken: string;
let noPermToken: string;
let readerToken: string;

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const json = (t: string) => ({ ...auth(t), "content-type": "application/json" });

async function cleanup() {
    await prisma.distributionCenter.deleteMany({ where: { name: { startsWith: "DC ROUTE-TEST" } } });
}

beforeAll(async () => {
    // The actor is an SSO session: the token carries the session email and the Ticketing keys of the ID token.
    superToken = (await createSessionToken({ is_system: true, permissions: ALL_PERMS, email: "superadmin@test.local" })).accessToken;
    noPermToken = (await createSessionToken({ email: "staff@test.local" })).accessToken;
    readerToken = (await createSessionToken({ permissions: ["ticketing:distribution-center:read"], email: "reader@test.local" })).accessToken;
});

beforeEach(cleanup);
afterAll(cleanup);

describe("/api/app/distribution-centers", () => {
    it("returns 401 without a token", async () => {
        const res = await app.request("/api/app/distribution-centers");
        expect(res.status).toBe(401);
    });

    it("returns 403 without the permission", async () => {
        const res = await app.request("/api/app/distribution-centers", { headers: auth(noPermToken) });
        expect(res.status).toBe(403);
    });

    it("returns 403 when a reader creates", async () => {                     // read key ≠ write key
        const res = await app.request("/api/app/distribution-centers", {
            method: "POST", headers: json(readerToken), body: JSON.stringify({ code: "RT-A", name: "DC ROUTE-TEST A" }),
        });
        expect(res.status).toBe(403);
    });

    it("creates a distribution center and writes the activity log", async () => {
        const res = await app.request("/api/app/distribution-centers", {
            method: "POST", headers: json(superToken),
            body: JSON.stringify({ code: "RT-C", name: "DC ROUTE-TEST Create", status: "ACTIVE" }),
        });

        expect(res.status).toBe(201);
        const body = (await res.json()) as { data: { slug: string } };
        expect(body.data.slug).toBe("dc-route-test-create");
        const logs = await prisma.loggingActivity.count({ where: { email: "superadmin@test.local", activity: "CREATE" } });
        expect(logs).toBeGreaterThan(0);
    });

    it("returns 422 for an invalid body", async () => {
        const res = await app.request("/api/app/distribution-centers", {
            method: "POST", headers: json(superToken), body: JSON.stringify({ name: "" }),
        });
        expect(res.status).toBe(422);
    });
});
```

- The keys `ticketing:distribution-center:read` and `ticketing:distribution-center:write` are example keys. A real key also goes into the regenerated ERP manifest (ADR 0011) (`backend-auth`).
- Tokens come from `createSessionToken` (`src/test/helpers/session.ts`): it creates the
  `SsoSession` and mints the access token with `fid`. A token without a live session fails
  `authenticate` with 401.
- A 403 test uses `is_system: false`; a system token bypasses `requirePerm` (T02).
- A route under `me/` (S01 exception) has no 403 test. Test own-session scope instead: another
  person's data → 404.
- An SSO protocol route (S01 exception) has no 403 test. Test the failure path of its credential
  instead.
- Assert `res.status` explicitly. Parse the body with the shared schema when the shape matters.
- Rate limiting is off under `NODE_ENV=test`; do not test it through the global limiter.

## List sort keys

Add one route or service test per sort key of the Query schema (`sortBy=name`, `sortBy=region`,
both directions) and the trash filter. The raw SQL report order has its own switch; test each
branch.

## Modules that change a stock position, an allocated quantity, or a status

Add, at the service level:
- T07 — 10 parallel calls (or a held-lock deterministic race) with the invariant asserted from the database;
- T08 — replay, other payload → 409 `IDEMPOTENCY_CONFLICT`, parallel identical → one effect, key per actor;
- T11 — one test per abuse-case row of `docs/modules/<module>/README.md`.

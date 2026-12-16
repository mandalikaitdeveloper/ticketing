# Template 05 — `<feature>.controller.ts`, `<feature>.route.ts`, Mount

## `<feature>.controller.ts`

Thin handlers: read the validated input, call one service function, write the activity log for a
mutation, return through `sendSuccess` (A04, S02, H05). No Prisma, no business `if`s.

```ts
import type { Context } from "hono";
import { sendSuccess, csvResponse } from "../../../lib/api.response.js";
import { getValidated } from "../../../lib/validator.js";
import { logActivity } from "../../../lib/activity-logger.js";
import * as distributionCenterService from "./distribution-center.service.js";
import type { ParamDistributionCenterDTO, QueryDistributionCenterDTO, RequestDistributionCenterDTO } from "./distribution-center.schema.js";
import type { RequestUser } from "../../../types/index.js";

export const listHandler = async (c: Context) => {
    const query = getValidated<QueryDistributionCenterDTO>(c, "query");
    return sendSuccess(c, await distributionCenterService.list(query), 200);
};

export const detailHandler = async (c: Context) => {
    const { slug } = getValidated<ParamDistributionCenterDTO>(c, "param");
    return sendSuccess(c, await distributionCenterService.detail(slug), 200);
};

export const createHandler = async (c: Context) => {
    const body = getValidated<RequestDistributionCenterDTO>(c, "json");
    const actorEmail = (c.get("user") as RequestUser).email;
    const data = await distributionCenterService.create(body, actorEmail);
    await logActivity(c, "CREATE", `Distribution center: ${data.name} [${data.code}]`);
    return sendSuccess(c, data, 201);
};

export const updateHandler = async (c: Context) => {
    const { slug } = getValidated<ParamDistributionCenterDTO>(c, "param");
    const body = getValidated<Partial<Omit<RequestDistributionCenterDTO, "code">>>(c, "json");
    const actorEmail = (c.get("user") as RequestUser).email;
    const data = await distributionCenterService.update(slug, body, actorEmail);
    await logActivity(c, "UPDATE", `Distribution center: ${data.name} [${data.code}]`);
    return sendSuccess(c, data, 200);
};

export const softDeleteHandler = async (c: Context) => {
    const { slug } = getValidated<ParamDistributionCenterDTO>(c, "param");
    const actorEmail = (c.get("user") as RequestUser).email;
    const data = await distributionCenterService.softDelete(slug, actorEmail);
    await logActivity(c, "DELETE", `Soft deleted distribution center ${slug}`);
    return sendSuccess(c, data, 200);
};

export const exportHandler = async (c: Context) => {
    const query = getValidated<QueryDistributionCenterDTO>(c, "query");
    const buffer = await distributionCenterService.exportCsv(query);
    return csvResponse(buffer, `distribution-centers-export-${Date.now()}.csv`);
};
```

- Import the service as a namespace: `import * as distributionCenterService`.
- The actor comes from the token: `(c.get("user") as RequestUser).email` (and `.id` when the
  service needs the account id). Never from the body (S10).
- `hasPerm(c, key)` (from `src/lib/validator.ts`) strips RBAC-gated response fields; it mirrors
  the `is_system` bypass of `requirePerm`.
- A document action with a replay (for example release of a replenishment plan):
  `if (replayed) return sendSuccess(c, document, 200);` before `logActivity`, so a retry writes
  no second log row. No Ticketing reference yet; follow the template.
- PATCH of a subset uses `Pick<RequestFeatureDTO, "field">` inline.

## `<feature>.route.ts`

```ts
import { Hono } from "hono";
import { requirePerm } from "../../../middleware/permission.js";
import { validate } from "../../../lib/validator.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { ParamDistributionCenterSchema, QueryDistributionCenterSchema, RequestDistributionCenterSchema } from "./distribution-center.schema.js";
import { createHandler, detailHandler, exportHandler, listHandler, softDeleteHandler, updateHandler } from "./distribution-center.controller.js";
import type { RequestUser } from "../../../types/index.js";

const distributionCenterRoute = new Hono<{ Variables: { user: RequestUser } }>();

// Sub-routers and static paths BEFORE dynamic /:slug — Hono matches top-down.
// A sub-feature router mounts here, for example distributionCenterRoute.route("/region", regionRoute);

distributionCenterRoute.get("/", requirePerm(PERMISSIONS.ticketing.distributionCenterRead), validate("query", QueryDistributionCenterSchema), listHandler);
distributionCenterRoute.post("/", requirePerm(PERMISSIONS.ticketing.distributionCenterWrite), validate("json", RequestDistributionCenterSchema), createHandler);
distributionCenterRoute.get(
    "/export",
    requirePerm(PERMISSIONS.ticketing.distributionCenterRead),
    validate("query", QueryDistributionCenterSchema.omit({ page: true, take: true })),
    exportHandler,
);

distributionCenterRoute.get("/:slug", requirePerm(PERMISSIONS.ticketing.distributionCenterRead), validate("param", ParamDistributionCenterSchema), detailHandler);
distributionCenterRoute.put(
    "/:slug",
    requirePerm(PERMISSIONS.ticketing.distributionCenterWrite),
    validate("param", ParamDistributionCenterSchema),
    validate("json", RequestDistributionCenterSchema.omit({ code: true }).partial()),   // derived inline, never exported (H01)
    updateHandler,
);
distributionCenterRoute.delete("/:slug", requirePerm(PERMISSIONS.ticketing.distributionCenterWrite), validate("param", ParamDistributionCenterSchema), softDeleteHandler);

export default distributionCenterRoute;   // R006
```

- Order per registration: `requirePerm` → (`bodyLimit`) → `validate(...)` → handler (S01, S06, H02, H03).
- `PERMISSIONS.<group>.<leaf>` (re-exported by `src/lib/permissions.ts`; for example
  `PERMISSIONS.ticketing.integrationRead` in `integration-client.route.ts`) or the literal key. The
  `distributionCenter*` leaves are example names: add them to the registry first, with a `group`. Both are typed
  as `PermissionKey`, so a key outside the registry does not compile.
- Every route has its own `requirePerm`, including `/export`, `/import/*`, and
  `/report/*` (BSEC001). S01 exceptions (authenticated-only under `me/`, SSO protocol):
  `../../backend-dev-flow/references/rules/security.md` → S01.
- The `Variables: { user: RequestUser }` generic types `c.get("user")`.

## Mount

```ts
// a new top-level feature — src/modules/application/app.routes.ts
import distributionCenterRoute from "./distribution-center/distribution-center.route.js";
appRoutes.route("/distribution-centers", distributionCenterRoute);

// a sub-feature — in the parent route, before the parent's /:slug routes
distributionCenterRoute.route("/region", regionRoute);
```

`app.routes.ts` already applies `authenticate`, which also checks the SSO session. Never mount an application
route in `src/app.ts`.

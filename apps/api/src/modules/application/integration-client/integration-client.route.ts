import { Hono } from "hono";
import { requirePerm } from "../../../middleware/permission.js";
import { validate } from "../../../lib/validator.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import type { RequestUser } from "../../../types/index.js";
import {
    ParamIntegrationApiKeySchema, ParamIntegrationClientSchema, QueryIntegrationClientSchema,
    RequestIntegrationApiKeySchema, RequestIntegrationClientSchema,
} from "./integration-client.schema.js";
import {
    activateHandler, createHandler, createKeyHandler, detailHandler, listHandler, revokeKeyHandler,
    suspendHandler, updateHandler,
} from "./integration-client.controller.js";

const integrationClientRoute = new Hono<{ Variables: { user: RequestUser } }>();

integrationClientRoute.get("/", requirePerm(PERMISSIONS.ticketing.integrationRead), validate("query", QueryIntegrationClientSchema), listHandler);
integrationClientRoute.post("/", requirePerm(PERMISSIONS.ticketing.integrationManage), validate("json", RequestIntegrationClientSchema), createHandler);
integrationClientRoute.get("/:code", requirePerm(PERMISSIONS.ticketing.integrationRead), validate("param", ParamIntegrationClientSchema), detailHandler);
integrationClientRoute.put("/:code", requirePerm(PERMISSIONS.ticketing.integrationManage), validate("param", ParamIntegrationClientSchema), validate("json", RequestIntegrationClientSchema.omit({ code: true }).partial()), updateHandler);
integrationClientRoute.post("/:code/suspend", requirePerm(PERMISSIONS.ticketing.integrationManage), validate("param", ParamIntegrationClientSchema), suspendHandler);
integrationClientRoute.post("/:code/activate", requirePerm(PERMISSIONS.ticketing.integrationManage), validate("param", ParamIntegrationClientSchema), activateHandler);
integrationClientRoute.post("/:code/keys", requirePerm(PERMISSIONS.ticketing.integrationManage), validate("param", ParamIntegrationClientSchema), validate("json", RequestIntegrationApiKeySchema), createKeyHandler);
integrationClientRoute.post("/:code/keys/:prefix/revoke", requirePerm(PERMISSIONS.ticketing.integrationManage), validate("param", ParamIntegrationApiKeySchema), revokeKeyHandler);

export default integrationClientRoute;

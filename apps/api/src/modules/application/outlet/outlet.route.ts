import { Hono } from "hono";
import { requirePerm } from "../../../middleware/permission.js";
import { validate } from "../../../lib/validator.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { ParamOutletSchema, QueryOutletListSchema } from "./outlet.schema.js";
import { getOutletHandler, listOutletsHandler } from "./outlet.controller.js";

// Read-only module (BR1): no write route exists.
const outletRoute = new Hono();

outletRoute.get(
  "/",
  requirePerm(PERMISSIONS.ticketing.outletRead),
  validate("query", QueryOutletListSchema),
  listOutletsHandler
);

outletRoute.get(
  "/:code",
  requirePerm(PERMISSIONS.ticketing.outletRead),
  validate("param", ParamOutletSchema),
  getOutletHandler
);

export default outletRoute;

import { Hono } from "hono";
import { requirePerm } from "../../../middleware/permission.js";
import { validate } from "../../../lib/validator.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { QueryFgGroupingSchema } from "./fg-grouping.schema.js";
import { listFgGroupingHandler } from "./fg-grouping.controller.js";

// Read-only module (BR1): no write route exists.
const fgGroupingRoute = new Hono();

fgGroupingRoute.get(
  "/",
  requirePerm(PERMISSIONS.ticketing.fgGroupingRead),
  validate("query", QueryFgGroupingSchema),
  listFgGroupingHandler
);

export default fgGroupingRoute;

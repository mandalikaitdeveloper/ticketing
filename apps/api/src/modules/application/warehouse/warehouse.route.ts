import { Hono } from "hono";
import { requirePerm } from "../../../middleware/permission.js";
import { validate } from "../../../lib/validator.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { ParamWarehouseSchema, QueryWarehouseListSchema } from "./warehouse.schema.js";
import { getWarehouseHandler, listWarehousesHandler } from "./warehouse.controller.js";

// Read-only module (BR1): no write route exists.
const warehouseRoute = new Hono();

warehouseRoute.get(
  "/",
  requirePerm(PERMISSIONS.ticketing.warehouseRead),
  validate("query", QueryWarehouseListSchema),
  listWarehousesHandler
);

warehouseRoute.get(
  "/:slug",
  requirePerm(PERMISSIONS.ticketing.warehouseRead),
  validate("param", ParamWarehouseSchema),
  getWarehouseHandler
);

export default warehouseRoute;

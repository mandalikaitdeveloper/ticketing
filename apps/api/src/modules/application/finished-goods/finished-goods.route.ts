import { Hono } from "hono";
import { requirePerm } from "../../../middleware/permission.js";
import { validate } from "../../../lib/validator.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { QueryFinishedGoodsListSchema } from "./finished-goods.schema.js";
import { listFinishedGoodsFilterOptionsHandler, listFinishedGoodsHandler } from "./finished-goods.controller.js";

const finishedGoodsRoute = new Hono();

finishedGoodsRoute.get(
  "/",
  requirePerm(PERMISSIONS.ticketing.finishedGoodsRead),
  validate("query", QueryFinishedGoodsListSchema),
  listFinishedGoodsHandler
);

finishedGoodsRoute.get(
  "/filter-options",
  requirePerm(PERMISSIONS.ticketing.finishedGoodsRead),
  listFinishedGoodsFilterOptionsHandler
);

export default finishedGoodsRoute;

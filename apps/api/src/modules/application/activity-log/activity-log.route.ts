import { Hono } from "hono";
import { requirePerm } from "../../../middleware/permission.js";
import { validate } from "../../../lib/validator.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import {
  QueryActivityLogSchema,
  RequestActivityLogSchema,
  ParamActivityLogSchema,
} from "./activity-log.schema.js";
import {
  listActivityLogsHandler,
  enqueueCleanHandler,
  cleanStatusHandler,
} from "./activity-log.controller.js";

const activityLogRoute = new Hono();

activityLogRoute.get(
  "/",
  requirePerm(PERMISSIONS.ticketing.activityLogRead),
  validate("query", QueryActivityLogSchema),
  listActivityLogsHandler
);

activityLogRoute.post(
  "/clean",
  requirePerm(PERMISSIONS.ticketing.activityLogClean),
  validate("json", RequestActivityLogSchema),
  enqueueCleanHandler
);

activityLogRoute.get(
  "/clean/:jobId",
  requirePerm(PERMISSIONS.ticketing.activityLogClean),
  validate("param", ParamActivityLogSchema),
  cleanStatusHandler
);

export default activityLogRoute;

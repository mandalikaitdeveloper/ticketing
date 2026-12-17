import type { Context } from "hono";
import { sendSuccess } from "../../../lib/api.response.js";
import { getValidated } from "../../../lib/validator.js";
import { enqueueClean, getCleanStatus, listActivityLogs } from "./activity-log.service.js";
import { logActivity } from "../../../lib/activity-logger.js";
import type {
  QueryActivityLogDTO,
  RequestActivityLogDTO,
  ParamActivityLogDTO,
} from "./activity-log.schema.js";

export const listActivityLogsHandler = async (c: Context) => {
  const query = getValidated<QueryActivityLogDTO>(c, "query");
  return sendSuccess(c, await listActivityLogs(query), 200);
};

export const enqueueCleanHandler = async (c: Context) => {
  const body = getValidated<RequestActivityLogDTO>(c, "json");
  const user = c.get("user");
  const actorEmail = user?.email ?? "system@system.local";

  const result = await enqueueClean(body, actorEmail);
  await logActivity(
    c,
    "CLEAN",
    body.mode === "all"
      ? "Memulai pembersihan semua log aktivitas"
      : `Memulai pembersihan log lebih lama dari ${body.days} hari`,
  );
  return sendSuccess(c, result, 202);
};

export const cleanStatusHandler = async (c: Context) => {
  const { jobId } = getValidated<ParamActivityLogDTO>(c, "param");
  return sendSuccess(c, await getCleanStatus(jobId), 200);
};

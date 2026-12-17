import type { Context } from "hono";
import { sendSuccess } from "../../../../lib/api.response.js";
import { businessNow } from "../../../../lib/clock.js";
import { NotFoundError } from "../../../../lib/errors.js";
import * as dashboardService from "./dashboard.service.js";

/**
 * The three reads take no input and write nothing: no `logActivity` (BR12, AC20; R002 covers POST, PUT, PATCH, and DELETE only).
 * Each handler takes `now` once and gives it to the service, which uses it for every comparison (flow.md → Time).
 */
/** `GET /tickets/dashboard` has no read. Without this handler the path falls through to `/:number` and answers 422 (api.md: 404). */
export const notFoundHandler = (): never => {
    throw new NotFoundError();
};

export const lateHandler = async (c: Context) => sendSuccess(c, await dashboardService.readLate(businessNow()), 200);

export const workloadHandler = async (c: Context) => sendSuccess(c, await dashboardService.readWorkload(businessNow()), 200);

export const firstResponseHandler = async (c: Context) => sendSuccess(c, await dashboardService.readFirstResponse(businessNow()), 200);

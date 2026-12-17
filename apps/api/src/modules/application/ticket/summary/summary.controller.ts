import type { Context } from "hono";
import { sendSuccess } from "../../../../lib/api.response.js";
import { businessNow } from "../../../../lib/clock.js";
import { sessionActor, sessionSub } from "../internal/session.shared.js";
import * as summaryService from "./summary.service.js";

/**
 * The five reads of the ticket summary. A read writes no activity log and no history row (BR19, R002 covers writes only).
 * Each handler takes `now` once and passes it to the service, which uses it for every comparison and returns it as `generated_at`
 * (flow.md → Time). The query is a strict empty object that the route already checked, so no handler reads it.
 */

export const countersHandler = async (c: Context) => sendSuccess(c, await summaryService.getTicketCounters(sessionSub(c), sessionActor(c), businessNow()), 200);

export const statusCountsHandler = async (c: Context) => sendSuccess(c, await summaryService.getStatusCounts(businessNow()), 200);

export const priorityCountsHandler = async (c: Context) => sendSuccess(c, await summaryService.getPriorityCounts(businessNow()), 200);

export const categoryCountsHandler = async (c: Context) => sendSuccess(c, await summaryService.getCategoryCounts(businessNow()), 200);

export const resolutionTimeHandler = async (c: Context) => sendSuccess(c, await summaryService.getResolutionTime(businessNow()), 200);

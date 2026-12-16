import type { Context } from "hono";
import { sendSuccess } from "../../../../lib/api.response.js";
import { getValidated } from "../../../../lib/validator.js";
import { sessionSub } from "../internal/session.shared.js";
import type { ParamNotificationDTO, RequestNotificationSeenDTO } from "./notification.schema.js";
import * as notificationService from "./notification.service.js";

// The bell handlers change only the read state of the own rows of the session. They write no activity log (R002_EXEMPT, api.md → Activity log).

export const listHandler = async (c: Context) => sendSuccess(c, await notificationService.listNotifications(sessionSub(c)), 200);

export const seenHandler = async (c: Context) => {
    const body = getValidated<RequestNotificationSeenDTO>(c, "json");
    return sendSuccess(c, await notificationService.markNotificationsSeen(sessionSub(c), body), 200);
};

export const readHandler = async (c: Context) => {
    const { id } = getValidated<ParamNotificationDTO>(c, "param");
    return sendSuccess(c, await notificationService.markNotificationRead(sessionSub(c), id), 200);
};

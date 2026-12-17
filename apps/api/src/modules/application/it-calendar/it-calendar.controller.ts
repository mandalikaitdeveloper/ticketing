import type { Context } from "hono";
import { effectiveKeys } from "@ticketing/shared/rbac/scope";
import { sendSuccess } from "../../../lib/api.response.js";
import { getValidated } from "../../../lib/validator.js";
import type { RequestUser } from "../../../types/index.js";
import * as itCalendarService from "./it-calendar.service.js";
import type { QueryCalendarEntriesDTO } from "./it-calendar.schema.js";

/** The session `sub` is the only identity the service gets (S05, S10). The query never names a viewer or a key (AB6). */
const sessionSub = (c: Context): string => (c.get("user") as RequestUser).id;

/** The effective keys of the session at each request (README BR8). The `is_system` bypass adds no actor key. */
const viewerKeys = (c: Context): readonly string[] => {
    const user = c.get("user") as RequestUser;
    return effectiveKeys({ is_system: user.is_system === true, keys: user.perms ?? [] });
};

// A GET reads only, so no activity log (S02 applies to mutating handlers).
export const entriesHandler = async (c: Context) => {
    const query = getValidated<QueryCalendarEntriesDTO>(c, "query");
    return sendSuccess(c, await itCalendarService.listEntries(sessionSub(c), viewerKeys(c), query), 200);
};

export const itStaffHandler = async (c: Context) => sendSuccess(c, await itCalendarService.listItStaff(sessionSub(c)), 200);

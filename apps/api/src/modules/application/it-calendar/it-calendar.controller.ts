import type { Context } from "hono";
import { deriveRole, type TicketingRole } from "@ticketing/shared/rbac/roles";
import { sendSuccess } from "../../../lib/api.response.js";
import { getValidated } from "../../../lib/validator.js";
import type { RequestUser } from "../../../types/index.js";
import * as itCalendarService from "./it-calendar.service.js";
import type { QueryCalendarEntriesDTO } from "./it-calendar.schema.js";

/** The session `sub` is the only identity the service gets (S05, S10). The query never names a viewer or a role (AB6). */
const sessionSub = (c: Context): string => (c.get("user") as RequestUser).id;

/**
 * The role of the viewer, derived from the session at each request (BR1). The calendar gate lets only the three roles through,
 * so the fallback `requester` is the narrowest scope and never widens a read.
 */
const viewerRole = (c: Context): TicketingRole => {
    const user = c.get("user") as RequestUser;
    return deriveRole({ is_system: user.is_system, permissions: user.perms ?? [] }) ?? "requester";
};

// A GET reads only, so no activity log (S02 applies to mutating handlers).
export const entriesHandler = async (c: Context) => {
    const query = getValidated<QueryCalendarEntriesDTO>(c, "query");
    return sendSuccess(c, await itCalendarService.listEntries(sessionSub(c), viewerRole(c), query), 200);
};

export const itStaffHandler = async (c: Context) => sendSuccess(c, await itCalendarService.listItStaff(sessionSub(c)), 200);

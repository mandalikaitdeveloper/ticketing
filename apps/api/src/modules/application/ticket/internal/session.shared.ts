import type { Context } from "hono";
import { deriveRole } from "@ticketing/shared/rbac/roles";
import { holdsItStaffKey } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import type { SessionActor } from "../ticket.utils.js";

/**
 * What a controller of the ticket module reads of the session (S05, S10, N5). The `sub` is the only identity a service gets.
 * The role is derived at each request (S1 BR2), and the real IT Staff key is read from the key list: the `is_system` bypass
 * of `requirePerm` is not a key. A body never names the role, the sender, or the actor.
 */
export const sessionSub = (c: Context): string => (c.get("user") as RequestUser).id;

export function sessionActor(c: Context): SessionActor {
    const user = c.get("user") as RequestUser;
    return { role: deriveRole({ is_system: user.is_system, permissions: user.perms ?? [] }), holdsItStaffKey: holdsItStaffKey(user) };
}

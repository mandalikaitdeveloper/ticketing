import type { Context } from "hono";
import { effectiveKeys } from "@ticketing/shared/rbac/scope";
import type { RequestUser } from "../../../../types/index.js";
import type { SessionActor } from "../ticket.utils.js";

/**
 * What a controller of the ticket module reads of the session (S05, S10, rbac BR1). The `sub` is the only identity a service gets.
 * The keys are the effective keys of the session (`effectiveKeys`, README BR8): the `is_system` bypass adds the non-actor keys only.
 * A body never names a key, a sender, or the actor.
 */
export const sessionSub = (c: Context): string => (c.get("user") as RequestUser).id;

export function sessionActor(c: Context): SessionActor {
    const user = c.get("user") as RequestUser;
    return { keys: effectiveKeys({ is_system: user.is_system === true, keys: user.perms ?? [] }) };
}

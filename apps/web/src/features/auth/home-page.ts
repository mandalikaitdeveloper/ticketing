import { effectiveKeys } from "@ticketing/shared/rbac/scope";
import { PERMISSIONS } from "@/shared/permissions";

export type HomeKind = "dashboard" | "assignments" | "worklist" | "mine" | "first" | "profile" | "denied";

export interface HomePage {
    kind: HomeKind;
    /** Route of the home page; null when the page has no route (Akses Ditolak). */
    path: string | null;
}

const TICKETING_KEY_PREFIX = "ticketing:";
const PROFILE_PATH = "/me";

/**
 * Home page of a person (docs/modules/dashboard/README.md → BR2–BR5). The first matching rule decides:
 * 1. Effective `dashboard:read` (the session key, or the `is_system` exception of `effectiveKeys`) → Dasbor IT.
 * 2. The session ticket keys, in the order read-all, read-assigned, read-own. The session keys, not the effective
 *    keys: the `is_system` bypass adds ticket keys that must not pick a ticket page.
 * 3. Another Ticketing key → the first visible sidebar destination (`firstDestination`), else Profil.
 * 4. No Ticketing key → Akses Ditolak.
 * A hint only: the server checks the key at each request (S01).
 */
export function homeFor(permissions: readonly string[], isSystem = false, firstDestination: string | null = null): HomePage {
    if (effectiveKeys({ is_system: isSystem, keys: permissions }).includes(PERMISSIONS.ticketing.dashboardRead)) {
        return { kind: "dashboard", path: "/ticket/dashboard" };
    }
    const held = new Set(permissions);
    if (held.has(PERMISSIONS.ticketing.ticketReadAll)) return { kind: "assignments", path: "/ticket/assignment" };
    if (held.has(PERMISSIONS.ticketing.ticketReadAssigned)) return { kind: "worklist", path: "/ticket/worklist" };
    if (held.has(PERMISSIONS.ticketing.ticketReadOwn)) return { kind: "mine", path: "/ticket" };
    if (permissions.some((key) => key.startsWith(TICKETING_KEY_PREFIX))) {
        return firstDestination ? { kind: "first", path: firstDestination } : { kind: "profile", path: PROFILE_PATH };
    }
    return { kind: "denied", path: null };
}

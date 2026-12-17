import { PERMISSIONS } from "@/shared/permissions";

export type HomeKind = "assignments" | "worklist" | "mine" | "dashboard" | "denied";

export interface HomePage {
    kind: HomeKind;
    /** Route of the home page; null for the Akses Ditolak page, which has no route of its own. */
    path: string | null;
}

const TICKETING_KEY_PREFIX = "ticketing:";

/**
 * Home page of a person by the keys of the session (docs/modules/rbac/ui.md → Home page by keys, BR12).
 * The first matching row decides. Pass the keys of the session (`permissions`), not the effective keys:
 * the `is_system` bypass adds `ticket:read-all`, which must not pick Penugasan tiket for a system account
 * that holds no ticket key.
 * The route paths of the ticket screens are provisional (ui.md); the ticket module docs set them.
 * A hint only: the server checks the key at each request (S01).
 */
export function homeFor(permissions: readonly string[], isSystem = false): HomePage {
    const held = new Set(permissions);
    if (held.has(PERMISSIONS.ticketing.ticketReadAll)) return { kind: "assignments", path: "/ticket/assignments" };
    if (held.has(PERMISSIONS.ticketing.ticketReadAssigned)) return { kind: "worklist", path: "/ticket/worklist" };
    if (held.has(PERMISSIONS.ticketing.ticketReadOwn)) return { kind: "mine", path: "/ticket" };
    if (isSystem || permissions.some((key) => key.startsWith(TICKETING_KEY_PREFIX))) return { kind: "dashboard", path: "/" };
    return { kind: "denied", path: null };
}

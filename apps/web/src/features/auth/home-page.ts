import { PERMISSIONS } from "@/shared/permissions";

export type HomeKind = "assignments" | "worklist" | "mine" | "dashboard" | "denied";

export interface HomePage {
    kind: HomeKind;
    /** Route of the home page; null when the page has no route (Akses Ditolak, Antrean saya before S6). */
    path: string | null;
}

const TICKETING_KEY_PREFIX = "ticketing:";

/**
 * Home page of a person by the keys of the session (docs/modules/rbac/ui.md → Home page by keys, BR12).
 * The first matching row decides. Pass the keys of the session (`permissions`), not the effective keys:
 * the `is_system` bypass adds `ticket:read-all`, which must not pick Penugasan tiket for a system account
 * that holds no ticket key.
 * The paths come from the ticket module docs (S2, S5). Antrean saya (S6) has no route yet, so its path is null
 * and the resolver shows the dashboard; set the path when S6 adds `/ticket/worklist`.
 * A hint only: the server checks the key at each request (S01).
 */
export function homeFor(permissions: readonly string[], isSystem = false): HomePage {
    const held = new Set(permissions);
    if (held.has(PERMISSIONS.ticketing.ticketReadAll)) return { kind: "assignments", path: "/ticket/assignment" };
    if (held.has(PERMISSIONS.ticketing.ticketReadAssigned)) return { kind: "worklist", path: null };
    if (held.has(PERMISSIONS.ticketing.ticketReadOwn)) return { kind: "mine", path: "/ticket" };
    if (isSystem || permissions.some((key) => key.startsWith(TICKETING_KEY_PREFIX))) return { kind: "dashboard", path: "/" };
    return { kind: "denied", path: null };
}

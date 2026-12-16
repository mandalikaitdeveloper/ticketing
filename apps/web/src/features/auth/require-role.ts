import type { TicketingRole } from "@ticketing/shared/rbac/roles";
import type { PermissionKey } from "@/shared/permissions";
import type { jotaiStore } from "@/lib/store";
import { ApiClientError } from "@/lib/api";
import { isServer } from "@/lib/ssr";
import { currentUserAtom, isSuperAdminAtom } from "./auth.store";

export function requireRole(store: typeof jotaiStore, role: TicketingRole, permission: PermissionKey): void {
    requireAnyRole(store, [[role, permission]]);
}

export function requireAnyRole(store: typeof jotaiStore, choices: readonly (readonly [TicketingRole, PermissionKey])[]): void {
    if (isServer) return;
    const user = store.get(currentUserAtom);
    if (!user) return;
    const allowed = choices.some(([role, permission]) => user.role === role &&
        (user.permissions.includes(permission) || store.get(isSuperAdminAtom)));
    if (!allowed) {
        throw new ApiClientError(403, "Akun Anda tidak memiliki izin untuk membuka halaman ini.");
    }
}

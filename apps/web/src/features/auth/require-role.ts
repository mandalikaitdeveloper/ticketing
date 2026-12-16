import type { TicketingRole } from "@ticketing/shared/rbac/roles";
import type { PermissionKey } from "@/shared/permissions";
import type { jotaiStore } from "@/lib/store";
import { ApiClientError } from "@/lib/api";
import { isServer } from "@/lib/ssr";
import { currentUserAtom } from "./auth.store";

export function requireRole(store: typeof jotaiStore, role: TicketingRole, permission: PermissionKey): void {
    if (isServer) return;
    const user = store.get(currentUserAtom);
    if (!user) return;
    if (user.role !== role || !user.permissions.includes(permission)) {
        throw new ApiClientError(403, "Akun Anda tidak memiliki izin untuk membuka halaman ini.");
    }
}

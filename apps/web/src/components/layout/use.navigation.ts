import { useMemo } from "react";
import { effectiveKeys } from "@ticketing/shared/rbac/scope";
import { homeFor, type HomePage } from "@/features/auth/home-page";
import { usePermissions } from "@/features/auth/use.permissions";
import { type PermissionKey } from "@/shared/permissions";
import { ACCOUNT_MENU_ITEMS } from "./account-menu.config";
import { filterSidebarGroups, filterSidebarItems, firstSidebarDestination, SIDEBAR_GROUPS, type PermPredicate } from "./sidebar.config";

/** Keep shell navigation on the same permission snapshot (effective keys, BR8). */
export function useNavigation() {
    const { hasAny } = usePermissions();

    return useMemo(() => {
        const can = (perm: PermissionKey | PermissionKey[]) =>
            hasAny(Array.isArray(perm) ? perm : [perm]);
        return {
            sidebarGroups: filterSidebarGroups(SIDEBAR_GROUPS, can),
            accountItems: filterSidebarItems(ACCOUNT_MENU_ITEMS, can),
        };
    }, [hasAny]);
}

/**
 * Home page of a session (docs/modules/dashboard BR2–BR5). The first visible sidebar destination uses the
 * effective keys, the same snapshot as the sidebar, so home never opens a link the sidebar hides.
 */
export function homeForSession(session: { permissions: readonly string[]; is_system: boolean }): HomePage {
    const held = new Set(effectiveKeys({ is_system: session.is_system, keys: session.permissions }));
    const can: PermPredicate = (perm) => (Array.isArray(perm) ? perm : [perm]).some((key) => held.has(key));
    return homeFor(session.permissions, session.is_system, firstSidebarDestination(filterSidebarGroups(SIDEBAR_GROUPS, can)));
}

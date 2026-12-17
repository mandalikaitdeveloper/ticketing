import { useMemo } from "react";
import { usePermissions } from "@/features/auth/use.permissions";
import { type PermissionKey } from "@/shared/permissions";
import { ACCOUNT_MENU_ITEMS } from "./account-menu.config";
import { filterSidebarGroups, filterSidebarItems, SIDEBAR_GROUPS } from "./sidebar.config";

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

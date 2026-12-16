import { useMemo } from "react";
import { useAtomValue } from "jotai";
import { currentUserAtom } from "@/features/auth/auth.store";
import { usePermissions } from "@/features/auth/use.permissions";
import { type PermissionKey } from "@/shared/permissions";
import { ACCOUNT_MENU_ITEMS } from "./account-menu.config";
import { filterSidebarGroups, filterSidebarItems, SIDEBAR_GROUPS } from "./sidebar.config";

/** Keep shell navigation on the same permission snapshot. */
export function useNavigation() {
    const { hasAny } = usePermissions();
    const user = useAtomValue(currentUserAtom);

    return useMemo(() => {
        const can = (perm: PermissionKey | PermissionKey[]) =>
            hasAny(Array.isArray(perm) ? perm : [perm]);
        return {
            sidebarGroups: filterSidebarGroups(SIDEBAR_GROUPS, can, user?.role),
            accountItems: filterSidebarItems(ACCOUNT_MENU_ITEMS, can),
        };
    }, [hasAny, user?.role]);
}

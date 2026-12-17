import { useMemo } from "react";
import { useAtomValue } from "jotai";
import { currentUserAtom } from "@/features/auth/auth.store";
import { homeFor } from "@/features/auth/home-page";
import { usePermissions } from "@/features/auth/use.permissions";
import { type PermissionKey } from "@/shared/permissions";
import { ACCOUNT_MENU_ITEMS } from "./account-menu.config";
import { filterSidebarGroups, filterSidebarItems, SIDEBAR_GROUPS } from "./sidebar.config";

/** Keep shell navigation on the same permission snapshot (effective keys, BR8). */
export function useNavigation() {
    const { hasAny } = usePermissions();
    const user = useAtomValue(currentUserAtom);

    return useMemo(() => {
        const can = (perm: PermissionKey | PermissionKey[]) =>
            hasAny(Array.isArray(perm) ? perm : [perm]);
        // The home rule reads the keys of the session, not the effective keys (D4, rbac BR12).
        const home = user ? homeFor(user.permissions, user.is_system).kind : undefined;
        return {
            sidebarGroups: filterSidebarGroups(SIDEBAR_GROUPS, can, home),
            accountItems: filterSidebarItems(ACCOUNT_MENU_ITEMS, can, home),
        };
    }, [hasAny, user]);
}

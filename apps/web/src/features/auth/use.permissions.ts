import { useMemo } from "react";
import { useAtomValue } from "jotai";
import type { PermissionKey } from "@/shared/permissions";
import { permissionsAtom } from "./auth.store";

export interface PermissionChecker {
    /** Effective permission keys of the current user (empty when unauthenticated). */
    perms: string[];
    /** Holds a single permission. */
    has: (key: PermissionKey) => boolean;
    /** Holds at least one of the given permissions. */
    hasAny: (keys: readonly PermissionKey[]) => boolean;
    /** Holds every one of the given permissions. */
    hasAll: (keys: readonly PermissionKey[]) => boolean;
}

/**
 * Read-only view of the current user's effective keys (`effectiveKeys`, BR8), derived from the auth store.
 * Drives `<Can>`, sidebar filtering, and route guards. A hint only: the backend `requirePerm` decides.
 * Memoised on the key set so consumers don't recompute the lookup Set on every render.
 */
export function usePermissions(): PermissionChecker {
    const perms = useAtomValue(permissionsAtom);

    return useMemo<PermissionChecker>(() => {
        const set = new Set(perms);
        return {
            perms,
            has: (key) => set.has(key),
            hasAny: (keys) => keys.some((k) => set.has(k)),
            hasAll: (keys) => keys.every((k) => set.has(k)),
        };
    }, [perms]);
}

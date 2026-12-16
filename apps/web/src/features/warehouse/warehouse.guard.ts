import { isRedirect } from "@tanstack/react-router";
import { requirePermission } from "@/features/auth/require-permission";
import { ApiClientError } from "@/lib/api";
import type { jotaiStore } from "@/lib/store";
import { PERMISSIONS } from "@/shared/permissions";

/**
 * Route guard of Gudang, list and detail (UX only; the API `requirePerm` is the boundary).
 * The shared guard redirects a user without the key. These routes show Akses Ditolak
 * instead, so the denial becomes the 403 the route error already presents.
 * A throw in `beforeLoad` stops the loader, so no warehouse request leaves the browser.
 */
export function requireWarehouseRead(store: typeof jotaiStore): void {
    try {
        requirePermission(store, PERMISSIONS.ticketing.warehouseRead);
    } catch (error) {
        if (isRedirect(error)) throw new ApiClientError(403, "Anda tidak memiliki izin untuk membuka Gudang.");
        throw error;
    }
}

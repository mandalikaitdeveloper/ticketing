import { isRedirect } from "@tanstack/react-router";
import { requirePermission } from "@/features/auth/require-permission";
import { ApiClientError } from "@/lib/api";
import type { jotaiStore } from "@/lib/store";
import { PERMISSIONS } from "@/shared/permissions";

/**
 * Route guard of Daftar Produk (UX only; the API `requirePerm` is the boundary).
 * The shared guard redirects a user without the key. This route shows Akses Ditolak
 * instead, so the denial becomes the 403 the route error already presents.
 * A throw in `beforeLoad` stops the loader, so no catalog request leaves the browser.
 */
export function requireFinishedGoodsRead(store: typeof jotaiStore): void {
    try {
        requirePermission(store, PERMISSIONS.ticketing.finishedGoodsRead);
    } catch (error) {
        if (isRedirect(error)) throw new ApiClientError(403, "Anda tidak memiliki izin untuk membuka Daftar Produk.");
        throw error;
    }
}

import { apiFetch } from "@/lib/api";
import type {
    QueryWarehouseListDTO,
    ResponseWarehouseDetailDTO,
    ResponseWarehouseListDTO,
} from "@ticketing/shared/warehouse/warehouse.schema";

const BASE = "/warehouses";

// GET /warehouses — one offset page with the matching total (perm drp:warehouse:read).
// Absent search and type are left out.
export const list = (query: QueryWarehouseListDTO): Promise<ResponseWarehouseListDTO> => {
    const searchParams: Record<string, string | number> = {
        page: query.page,
        take: query.take,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
    };
    if (query.search !== undefined) searchParams.search = query.search;
    if (query.type !== undefined) searchParams.type = query.type;
    return apiFetch<ResponseWarehouseListDTO>(BASE, { searchParams });
};

// GET /warehouses/:slug — one warehouse with the outlets it supplies (same permission).
// The slug is one path segment: encode it.
export const detail = (slug: string): Promise<ResponseWarehouseDetailDTO> =>
    apiFetch<ResponseWarehouseDetailDTO>(`${BASE}/${encodeURIComponent(slug)}`);

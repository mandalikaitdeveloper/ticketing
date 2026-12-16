import { apiFetch } from "@/lib/api";
import type {
    QueryOutletListDTO,
    ResponseOutletDetailDTO,
    ResponseOutletListDTO,
} from "@ticketing/shared/outlet/outlet.schema";

const BASE = "/outlets";

// GET /outlets — one offset page with the matching total (perm drp:outlet:read).
// Absent search and type are left out.
export const list = (query: QueryOutletListDTO): Promise<ResponseOutletListDTO> => {
    const searchParams: Record<string, string | number> = {
        page: query.page,
        take: query.take,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
    };
    if (query.search !== undefined) searchParams.search = query.search;
    if (query.type !== undefined) searchParams.type = query.type;
    return apiFetch<ResponseOutletListDTO>(BASE, { searchParams });
};

// GET /outlets/:code — one outlet with its supplying warehouses (same permission).
// The code is one path segment: encode it.
export const detail = (code: string): Promise<ResponseOutletDetailDTO> =>
    apiFetch<ResponseOutletDetailDTO>(`${BASE}/${encodeURIComponent(code)}`);

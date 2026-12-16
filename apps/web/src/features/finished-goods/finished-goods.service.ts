import { apiFetch } from "@/lib/api";
import type {
    QueryFinishedGoodsListDTO,
    ResponseFinishedGoodsFilterOptionsDTO,
    ResponseFinishedGoodsListDTO,
} from "@ticketing/shared/finished-goods/finished-goods.schema";

const BASE = "/finished-goods";

// GET /finished-goods — one offset page with the matching total (perm drp:finished-goods:read).
// Absent criteria are left out. The list never sends a cursor upstream.
export const list = (query: QueryFinishedGoodsListDTO): Promise<ResponseFinishedGoodsListDTO> => {
    const searchParams: Record<string, string | number> = { page: query.page, take: query.take };
    if (query.search !== undefined) searchParams.search = query.search;
    if (query.category_slug !== undefined) searchParams.category_slug = query.category_slug;
    if (query.size !== undefined) searchParams.size = query.size;
    if (query.status !== undefined) searchParams.status = query.status;
    if (query.gender !== undefined) searchParams.gender = query.gender;
    return apiFetch<ResponseFinishedGoodsListDTO>(BASE, { searchParams });
};

// GET /finished-goods/filter-options — category and size selector values (same permission).
export const filterOptions = (): Promise<ResponseFinishedGoodsFilterOptionsDTO> =>
    apiFetch<ResponseFinishedGoodsFilterOptionsDTO>(`${BASE}/filter-options`);

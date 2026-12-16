import { apiFetch } from "@/lib/api";
import type { QueryFgGroupingDTO, ResponseFgGroupingListDTO } from "@ticketing/shared/fg-grouping/fg-grouping.schema";

const BASE = "/fg-grouping";

// GET /fg-grouping — one offset page of groups with the matching total (perm drp:fg-grouping:read).
// An absent search is left out.
export const list = (query: QueryFgGroupingDTO): Promise<ResponseFgGroupingListDTO> => {
    const searchParams: Record<string, string | number> = { page: query.page, take: query.take };
    if (query.search !== undefined) searchParams.search = query.search;
    return apiFetch<ResponseFgGroupingListDTO>(BASE, { searchParams });
};

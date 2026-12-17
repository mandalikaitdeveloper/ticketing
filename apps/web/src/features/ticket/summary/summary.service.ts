import { apiFetch } from "@/lib/api";
import type {
    ResponseTicketCategoryCountsDTO, ResponseTicketCountersDTO, ResponseTicketPriorityCountsDTO,
    ResponseTicketResolutionTimeDTO, ResponseTicketStatusCountsDTO,
} from "@ticketing/shared/ticket/summary/summary.schema";

const BASE = "/tickets";

export const counters = (): Promise<ResponseTicketCountersDTO> =>
    apiFetch<ResponseTicketCountersDTO>(`${BASE}/counters`);
export const statusCounts = (): Promise<ResponseTicketStatusCountsDTO> =>
    apiFetch<ResponseTicketStatusCountsDTO>(`${BASE}/dashboard/status-counts`);
export const priorityCounts = (): Promise<ResponseTicketPriorityCountsDTO> =>
    apiFetch<ResponseTicketPriorityCountsDTO>(`${BASE}/dashboard/priority-counts`);
export const categoryCounts = (): Promise<ResponseTicketCategoryCountsDTO> =>
    apiFetch<ResponseTicketCategoryCountsDTO>(`${BASE}/dashboard/category-counts`);
export const resolutionTime = (): Promise<ResponseTicketResolutionTimeDTO> =>
    apiFetch<ResponseTicketResolutionTimeDTO>(`${BASE}/dashboard/resolution-time`);

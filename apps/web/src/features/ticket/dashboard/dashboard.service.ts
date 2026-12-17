import { apiFetch } from "@/lib/api";
import type {
    ResponseTicketDashboardFirstResponseDTO, ResponseTicketDashboardLateDTO, ResponseTicketDashboardWorkloadDTO,
} from "@ticketing/shared/ticket/dashboard/dashboard.schema";

const BASE = "/tickets/dashboard";

export const late = (): Promise<ResponseTicketDashboardLateDTO> =>
    apiFetch<ResponseTicketDashboardLateDTO>(`${BASE}/late`);
export const workload = (): Promise<ResponseTicketDashboardWorkloadDTO> =>
    apiFetch<ResponseTicketDashboardWorkloadDTO>(`${BASE}/workload`);
export const firstResponse = (): Promise<ResponseTicketDashboardFirstResponseDTO> =>
    apiFetch<ResponseTicketDashboardFirstResponseDTO>(`${BASE}/first-response`);

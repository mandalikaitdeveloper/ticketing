import { apiFetch } from "@/lib/api";
import type {
    QueryCalendarEntriesDTO,
    ResponseCalendarEntriesDTO,
    ResponseCalendarItStaffDTO,
} from "@ticketing/shared/it-calendar/it-calendar.schema";

const BASE = "/it-calendar";

export const entries = (params: QueryCalendarEntriesDTO): Promise<ResponseCalendarEntriesDTO> =>
    apiFetch<ResponseCalendarEntriesDTO>(`${BASE}/entries`, { searchParams: params });

export const itStaff = (): Promise<ResponseCalendarItStaffDTO> =>
    apiFetch<ResponseCalendarItStaffDTO>(`${BASE}/it-staff`);

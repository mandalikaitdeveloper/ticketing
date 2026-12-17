import { apiFetch } from "@/lib/api";
import type {
    QueryHolidayListDTO, RequestHolidayCreateDTO, RequestHolidayRenameDTO,
    ResponseHolidayCreateDTO, ResponseHolidayDeleteDTO, ResponseHolidayListDTO, ResponseHolidayRenameDTO,
} from "@ticketing/shared/holiday/holiday.schema";

const BASE = "/holidays";

export const list = (params: QueryHolidayListDTO = {}): Promise<ResponseHolidayListDTO> =>
    apiFetch<ResponseHolidayListDTO>(BASE, { searchParams: params });
export const create = (body: RequestHolidayCreateDTO): Promise<ResponseHolidayCreateDTO> =>
    apiFetch<ResponseHolidayCreateDTO>(BASE, { method: "POST", json: body });
export const rename = (date: string, body: RequestHolidayRenameDTO): Promise<ResponseHolidayRenameDTO> =>
    apiFetch<ResponseHolidayRenameDTO>(`${BASE}/${date}`, { method: "PATCH", json: body });
export const remove = (date: string): Promise<ResponseHolidayDeleteDTO> =>
    apiFetch<ResponseHolidayDeleteDTO>(`${BASE}/${date}`, { method: "DELETE" });

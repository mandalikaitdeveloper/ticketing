import { apiFetch } from "@/lib/api";
import type {
    QueryTicketDTO, QueryTicketChangeDTO, RequestTicketCreateDTO, RequestTicketEditDTO, RequestTicketCancelDTO,
    ResponseTicketListDTO, ResponseTicketDTO, ResponseTicketChangeListDTO, ResponseTicketCategoryListDTO,
    ResponseTicketCreateDTO,
} from "@ticketing/shared/ticket/ticket.schema";
import { ticketMultipart } from "./reply/attachment-files";

const BASE = "/tickets";

export const list = (query: QueryTicketDTO): Promise<ResponseTicketListDTO> =>
    apiFetch<ResponseTicketListDTO>(BASE, { searchParams: query });
export const categories = (): Promise<ResponseTicketCategoryListDTO> =>
    apiFetch<ResponseTicketCategoryListDTO>(`${BASE}/categories`);
export const detail = (number: number): Promise<ResponseTicketDTO> =>
    apiFetch<ResponseTicketDTO>(`${BASE}/${number}`);
export const changes = (number: number, query: QueryTicketChangeDTO): Promise<ResponseTicketChangeListDTO> =>
    apiFetch<ResponseTicketChangeListDTO>(`${BASE}/${number}/changes`, { searchParams: query });
export const create = (body: RequestTicketCreateDTO, files: readonly File[]): Promise<ResponseTicketCreateDTO> =>
    apiFetch<ResponseTicketCreateDTO>(BASE, { method: "POST", formData: ticketMultipart({
        title: body.title, type: body.type, category_id: body.category_id, description: body.description,
        idempotency_key: body.idempotency_key,
    }, files) });
export const edit = (number: number, body: RequestTicketEditDTO): Promise<ResponseTicketDTO> =>
    apiFetch<ResponseTicketDTO>(`${BASE}/${number}`, { method: "PATCH", json: body });
export const cancel = (number: number, body: RequestTicketCancelDTO): Promise<ResponseTicketDTO> =>
    apiFetch<ResponseTicketDTO>(`${BASE}/${number}/cancel`, { method: "POST", json: body });

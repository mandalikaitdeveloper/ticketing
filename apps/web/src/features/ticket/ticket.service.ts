import { apiFetch } from "@/lib/api";
import type {
    QueryTicketDTO, QueryTicketChangeDTO, RequestTicketCreateDTO, RequestTicketEditDTO, RequestTicketCancelDTO,
    ResponseTicketListDTO, ResponseTicketDTO, ResponseTicketChangeListDTO, ResponseTicketCategoryListDTO,
    ResponseTicketCreateDTO,
    QueryTicketAssignmentDTO, QueryTicketTargetSuggestionInputDTO, RequestTicketAssignDTO, RequestTicketReassignDTO,
    RequestTicketRejectDTO, RequestTicketChangeTypeDTO, RequestTicketChangePriorityDTO,
    ResponseTicketAssigneeListDTO, ResponseTicketAssignmentListDTO, ResponseTicketTargetSuggestionDTO,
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

export const assignments = (query: QueryTicketAssignmentDTO): Promise<ResponseTicketAssignmentListDTO> =>
    apiFetch<ResponseTicketAssignmentListDTO>(`${BASE}/assignments`, { searchParams: query });
export const assignees = (): Promise<ResponseTicketAssigneeListDTO> =>
    apiFetch<ResponseTicketAssigneeListDTO>(`${BASE}/assignees`);
export const targetSuggestion = (number: number, query: QueryTicketTargetSuggestionInputDTO): Promise<ResponseTicketTargetSuggestionDTO> =>
    apiFetch<ResponseTicketTargetSuggestionDTO>(`${BASE}/${number}/target-suggestion`, { searchParams: query });
export const assign = (number: number, body: RequestTicketAssignDTO): Promise<ResponseTicketDTO> =>
    apiFetch<ResponseTicketDTO>(`${BASE}/${number}/assign`, { method: "POST", json: body });
export const reassign = (number: number, body: RequestTicketReassignDTO): Promise<ResponseTicketDTO> =>
    apiFetch<ResponseTicketDTO>(`${BASE}/${number}/reassign`, { method: "POST", json: body });
export const reject = (number: number, body: RequestTicketRejectDTO): Promise<ResponseTicketDTO> =>
    apiFetch<ResponseTicketDTO>(`${BASE}/${number}/reject`, { method: "POST", json: body });
export const changeType = (number: number, body: RequestTicketChangeTypeDTO): Promise<ResponseTicketDTO> =>
    apiFetch<ResponseTicketDTO>(`${BASE}/${number}/change-type`, { method: "POST", json: body });
export const changePriority = (number: number, body: RequestTicketChangePriorityDTO): Promise<ResponseTicketDTO> =>
    apiFetch<ResponseTicketDTO>(`${BASE}/${number}/change-priority`, { method: "POST", json: body });

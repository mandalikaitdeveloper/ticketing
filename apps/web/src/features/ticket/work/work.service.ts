import { apiFetch } from "@/lib/api";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import {
    RequestTicketRequestInfoSchema, RequestTicketReopenSchema, RequestTicketResolveSchema,
    type QueryTicketWorklistDTO, type RequestTicketCloseDTO, type RequestTicketCloseNoResponseDTO,
    type RequestTicketReopenDTO, type RequestTicketRequestInfoDTO, type RequestTicketResolveDTO,
    type RequestTicketStartDTO, type ResponseTicketWorkResultDTO, type ResponseTicketWorklistDTO,
} from "@ticketing/shared/ticket/work/work.schema";
import { ticketMultipart } from "../reply/attachment-files";

const BASE = "/tickets";
const post = (number: number, action: string, json: object): Promise<ResponseTicketDTO> =>
    apiFetch<ResponseTicketDTO>(`${BASE}/${number}/${action}`, { method: "POST", json });

export const worklist = (query: QueryTicketWorklistDTO): Promise<ResponseTicketWorklistDTO> =>
    apiFetch<ResponseTicketWorklistDTO>(`${BASE}/worklist`, { searchParams: query });

export const start = (number: number, body: RequestTicketStartDTO): Promise<ResponseTicketDTO> => post(number, "start", body);
export const close = (number: number, body: RequestTicketCloseDTO): Promise<ResponseTicketDTO> => post(number, "close", body);
export const closeWithoutResponse = (number: number, body: RequestTicketCloseNoResponseDTO): Promise<ResponseTicketDTO> =>
    post(number, "close-without-response", body);

// The three text actions send the S3 multipart shape. The schema parse drops nothing and refuses an unknown key (AB8).
const multipart = (number: number, action: string, fields: Record<string, string | number>, files: readonly File[]) =>
    apiFetch<ResponseTicketWorkResultDTO>(`${BASE}/${number}/${action}`, { method: "POST", formData: ticketMultipart(fields, files) });

export const requestInfo = (number: number, body: RequestTicketRequestInfoDTO, files: readonly File[]): Promise<ResponseTicketWorkResultDTO> =>
    multipart(number, "request-info", RequestTicketRequestInfoSchema.parse(body), files);
export const resolve = (number: number, body: RequestTicketResolveDTO, files: readonly File[]): Promise<ResponseTicketWorkResultDTO> =>
    multipart(number, "resolve", RequestTicketResolveSchema.parse(body), files);
export const reopen = (number: number, body: RequestTicketReopenDTO, files: readonly File[]): Promise<ResponseTicketWorkResultDTO> =>
    multipart(number, "reopen", RequestTicketReopenSchema.parse(body), files);

import { apiFetch } from "@/lib/api";
import type { ResponseTicketAttachmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import {
    RequestTicketReplySchema, type QueryTicketReplyDTO, type RequestTicketReplyDTO,
    type RequestTicketReplyDeleteDTO, type RequestTicketAttachmentDeleteDTO,
    type ResponseTicketReplyListDTO, type ResponseTicketReplyCreateDTO,
    type ResponseTicketReplyDTO, type ResponseTicketAttachmentLinkDTO,
} from "@ticketing/shared/ticket/reply/reply.schema";
import { ticketMultipart } from "./attachment-files";

const ticketPath = (number: number) => `/tickets/${number}`;
const filePath = (number: number, id: string) => `${ticketPath(number)}/attachments/${encodeURIComponent(id)}`;

export const list = (number: number, query: QueryTicketReplyDTO): Promise<ResponseTicketReplyListDTO> =>
    apiFetch<ResponseTicketReplyListDTO>(`${ticketPath(number)}/replies`, { searchParams: query });

export const post = (number: number, body: RequestTicketReplyDTO, files: readonly File[]): Promise<ResponseTicketReplyCreateDTO> =>
    apiFetch<ResponseTicketReplyCreateDTO>(`${ticketPath(number)}/replies`,
        { method: "POST", formData: ticketMultipart(RequestTicketReplySchema.parse(body), files) });

export const remove = (number: number, id: string, body: RequestTicketReplyDeleteDTO): Promise<ResponseTicketReplyDTO> =>
    apiFetch<ResponseTicketReplyDTO>(`${ticketPath(number)}/replies/${encodeURIComponent(id)}`, { method: "DELETE", json: body });

export const removeAttachment = (number: number, id: string, body: RequestTicketAttachmentDeleteDTO): Promise<ResponseTicketAttachmentDTO> =>
    apiFetch<ResponseTicketAttachmentDTO>(filePath(number, id), { method: "DELETE", json: body });

export const issueLink = (number: number, id: string): Promise<ResponseTicketAttachmentLinkDTO> =>
    apiFetch<ResponseTicketAttachmentLinkDTO>(`${filePath(number, id)}/links`, { method: "POST" });

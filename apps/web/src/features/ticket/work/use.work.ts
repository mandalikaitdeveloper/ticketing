import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import type {
    QueryTicketWorklistDTO, RequestTicketCloseDTO, RequestTicketCloseNoResponseDTO, RequestTicketReopenDTO,
    RequestTicketRequestInfoDTO, RequestTicketResolveDTO, RequestTicketStartDTO, ResponseTicketWorkResultDTO,
} from "@ticketing/shared/ticket/work/work.schema";
import { IT_CALENDAR_KEY } from "@/features/it-calendar/it-calendar.queries";
import type { ApiClientError } from "@/lib/api";
import { ticketNumber } from "../ticket.labels";
import { TICKET_KEY } from "../ticket.queries";
import { useTicketMutationFeedback } from "../use.ticket";
import { isDialogConflict, isWaitConflict } from "./work.errors";
import { workQueries } from "./work.queries";
import * as service from "./work.service";

export const useTicketWorklist = (query: QueryTicketWorklistDTO) => useQuery(workQueries.list(query));

const forbidden = (error: ApiClientError) => error.status === 403;

/**
 * A work action refreshes every ticket view. A 409 with its own dialog message skips the generic toast.
 * A wait conflict still reloads, because the open flag of the page was stale.
 */
function useWorkFeedback(title: string) {
    const client = useQueryClient();
    const { saved, recover } = useTicketMutationFeedback(title);
    return {
        saved: (ticket: ResponseTicketDTO, message: string) => {
            saved(ticket, message);
            // A start, a status change, or a close moves or ends a calendar bar (ADR 0024).
            void client.invalidateQueries({ queryKey: [IT_CALENDAR_KEY, "entries"], type: "all" });
        },
        recover: (error: ApiClientError) => {
            if (isWaitConflict(error)) void client.invalidateQueries({ queryKey: [TICKET_KEY], type: "all" });
            else if (!isDialogConflict(error)) recover(error);
        },
    };
}

function useActionTicketWork<Request>(
    number: number, mutate: (number: number, body: Request) => Promise<ResponseTicketDTO>, message: (number: number) => string,
) {
    const { saved, recover } = useWorkFeedback("Antrean Saya");
    return useMutation<ResponseTicketDTO, ApiClientError, Request>({
        mutationFn: (body) => mutate(number, body),
        throwOnError: forbidden,
        onSuccess: (ticket) => saved(ticket, message(ticket.number)),
        onError: recover,
    });
}

export const useActionTicketStart = (number: number) =>
    useActionTicketWork<RequestTicketStartDTO>(number, service.start, (value) => `Tiket ${ticketNumber(value)} mulai diproses`);
export const useActionTicketClose = (number: number) =>
    useActionTicketWork<RequestTicketCloseDTO>(number, service.close, (value) => `Tiket ${ticketNumber(value)} ditutup`);
export const useActionTicketCloseNoResponse = (number: number) =>
    useActionTicketWork<RequestTicketCloseNoResponseDTO>(number, service.closeWithoutResponse, (value) => `Tiket ${ticketNumber(value)} ditutup tanpa tanggapan`);

type TextRequest<Body> = { body: Body; files: readonly File[] };

function useFormTicketText<Body>(
    number: number, title: string, mutate: (number: number, body: Body, files: readonly File[]) => Promise<ResponseTicketWorkResultDTO>,
    message: (number: number) => string,
) {
    const { saved, recover } = useWorkFeedback(title);
    return useMutation<ResponseTicketWorkResultDTO, ApiClientError, TextRequest<Body>>({
        mutationFn: ({ body, files }) => mutate(number, body, files),
        throwOnError: forbidden,
        onSuccess: ({ replayed: _replayed, ...ticket }) => saved(ticket, message(ticket.number)),
        onError: recover,
    });
}

export const useFormTicketRequestInfo = (number: number) =>
    useFormTicketText<RequestTicketRequestInfoDTO>(number, "Antrean Saya", service.requestInfo, () => "Pertanyaan terkirim");
export const useFormTicketResolve = (number: number) =>
    useFormTicketText<RequestTicketResolveDTO>(number, "Antrean Saya", service.resolve, (value) => `Tiket ${ticketNumber(value)} ditandai selesai`);
export const useFormTicketReopen = (number: number) =>
    useFormTicketText<RequestTicketReopenDTO>(number, "Tiket Saya", service.reopen, (value) => `Tiket ${ticketNumber(value)} kembali diproses`);

import { useCallback, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useSetAtom } from "jotai";
import {
    QueryTicketSchema, type QueryTicketDTO, type QueryTicketChangeDTO, type RequestTicketCreateDTO,
    type RequestTicketEditDTO, type RequestTicketCancelDTO, type ResponseTicketCreateDTO, type ResponseTicketDTO,
} from "@ticketing/shared/ticket/ticket.schema";
import { ApiClientError } from "@/lib/api";
import { normalizeSearchInput } from "@/lib/list-page";
import { useDebouncedUrlInput } from "@/shared/hooks";
import { errorAtom, notificationAtom } from "@/shared/store";
import { ticketNumber } from "./ticket.labels";
import { TICKET_KEY, ticketQueries } from "./ticket.queries";
import * as service from "./ticket.service";

export const useTickets = (query: QueryTicketDTO) => useQuery(ticketQueries.list(query));
export const useTicket = (number: number) => useQuery(ticketQueries.detail(number));
export const useTicketChanges = (number: number, query: QueryTicketChangeDTO) => useQuery(ticketQueries.changes(number, query));
export const useTicketCategories = () => useQuery(ticketQueries.categories());

export function useTicketCreateKey() {
    const [key, setKey] = useState(() => crypto.randomUUID());
    const renewKey = () => setKey(crypto.randomUUID());
    return { key, renewKey };
}

function useTicketMutationFeedback() {
    const client = useQueryClient();
    const notify = useSetAtom(notificationAtom);
    const showError = useSetAtom(errorAtom);
    return {
        saved: (ticket: ResponseTicketDTO, message: string) => {
            client.setQueryData(ticketQueries.detail(ticket.number).queryKey, (previous) =>
                previous && previous.version > ticket.version ? previous : ticket);
            void client.invalidateQueries({ queryKey: [TICKET_KEY], type: "all" });
            notify({ title: "Tiket Saya", message });
        },
        recover: (error: ApiClientError) => {
            if (error.status === 409) showError({ message: "Tiket sudah berubah. Data dimuat ulang." });
            if (error.status === 409 || error.status === 404) {
                void client.invalidateQueries({ queryKey: [TICKET_KEY], type: "all" });
            }
        },
    };
}

const forbidden = (error: ApiClientError) => error.status === 403;

export function useFormTicketCreate() {
    const { saved } = useTicketMutationFeedback();
    return useMutation<ResponseTicketCreateDTO, ApiClientError, RequestTicketCreateDTO>({
        mutationFn: service.create,
        throwOnError: forbidden,
        onSuccess: ({ replayed: _replayed, ...ticket }) => saved(ticket, `Tiket ${ticketNumber(ticket.number)} dibuat`),
    });
}

export function useFormTicketEdit(number: number) {
    const { saved, recover } = useTicketMutationFeedback();
    return useMutation<ResponseTicketDTO, ApiClientError, RequestTicketEditDTO>({
        mutationFn: (body) => service.edit(number, body),
        throwOnError: forbidden,
        onSuccess: (ticket) => saved(ticket, "Perubahan disimpan"),
        onError: recover,
    });
}

export function useActionTicketCancel(number: number) {
    const { saved, recover } = useTicketMutationFeedback();
    return useMutation<ResponseTicketDTO, ApiClientError, RequestTicketCancelDTO>({
        mutationFn: (body) => service.cancel(number, body),
        throwOnError: forbidden,
        onSuccess: (ticket) => saved(ticket, `Tiket ${ticketNumber(ticket.number)} dibatalkan`),
        onError: recover,
    });
}

export function useTicketTableState() {
    const navigate = useNavigate({ from: "/ticket/" });
    const query = QueryTicketSchema.parse(useSearch({ from: "/(application)/ticket/" }));
    const patch = useCallback((next: Partial<QueryTicketDTO>) =>
        navigate({ search: (previous) => ({ ...previous, ...next }) }), [navigate]);
    const commitSearch = useCallback((value: string) => {
        void patch({ search: normalizeSearchInput(value), page: 1 });
    }, [patch]);
    const { value: search, setValue: setSearch } = useDebouncedUrlInput(query.search ?? "", commitSearch);
    return {
        query,
        search,
        setSearch,
        setStatus: (status: QueryTicketDTO["status"]) => patch({ status, page: 1 }),
        setType: (type: QueryTicketDTO["type"]) => patch({ type, page: 1 }),
        setPage: (page: number) => patch({ page }),
        setPageSize: (take: number) => patch({ take, page: 1 }),
        reset: () => {
            setSearch("");
            return patch({ search: undefined, type: undefined, status: undefined, page: 1 });
        },
    };
}

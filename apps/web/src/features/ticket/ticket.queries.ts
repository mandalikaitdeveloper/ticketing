import { queryOptions } from "@tanstack/react-query";
import type { QueryTicketChangeDTO, QueryTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import * as service from "./ticket.service";

export const TICKET_KEY = "ticket";

export const ticketQueries = {
    list: (query: QueryTicketDTO) => queryOptions({
        queryKey: [TICKET_KEY, "list", query],
        queryFn: () => service.list(query),
        staleTime: 30_000,
    }),
    detail: (number: number) => queryOptions({
        queryKey: [TICKET_KEY, "detail", number],
        queryFn: () => service.detail(number),
    }),
    changes: (number: number, query: QueryTicketChangeDTO) => queryOptions({
        queryKey: [TICKET_KEY, "changes", number, query],
        queryFn: () => service.changes(number, query),
        staleTime: 30_000,
    }),
    categories: () => queryOptions({
        queryKey: [TICKET_KEY, "categories"],
        queryFn: service.categories,
        staleTime: 30_000,
    }),
};

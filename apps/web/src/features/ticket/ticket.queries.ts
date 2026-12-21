import { queryOptions, skipToken } from "@tanstack/react-query";
import { QueryTicketAssignmentSchema, type QueryTicketAssignmentDTO, type QueryTicketChangeDTO,
    type QueryTicketDTO, type QueryTicketTargetSuggestionInputDTO } from "@ticketing/shared/ticket/ticket.schema";
import * as service from "./ticket.service";

export const TICKET_KEY = "ticket";
export const TARGET_SUGGESTION_KEY = ["ticket-target-suggestion"] as const;
export const defaultAssignmentSearch = QueryTicketAssignmentSchema.parse({});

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
    assignees: (active: boolean) => queryOptions({
        queryKey: [TICKET_KEY, "assignees"],
        queryFn: active ? service.assignees : skipToken,
        staleTime: 30_000,
    }),
    assignments: (query: QueryTicketAssignmentDTO) => queryOptions({
        queryKey: [TICKET_KEY, "assignments", query],
        queryFn: () => service.assignments(query),
        staleTime: 30_000,
    }),
    targetSuggestion: (number: number, query: QueryTicketTargetSuggestionInputDTO) => queryOptions({
        queryKey: [...TARGET_SUGGESTION_KEY, number, query],
        queryFn: () => service.targetSuggestion(number, query),
        staleTime: 0,
        retry: false,
    }),
};

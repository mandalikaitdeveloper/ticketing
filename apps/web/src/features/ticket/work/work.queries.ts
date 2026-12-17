import { queryOptions } from "@tanstack/react-query";
import { QueryTicketWorklistSchema, type QueryTicketWorklistDTO } from "@ticketing/shared/ticket/work/work.schema";
import { TICKET_KEY } from "../ticket.queries";
import * as service from "./work.service";

export const defaultWorklistSearch = QueryTicketWorklistSchema.parse({});

// Under the ticket root key, so the one invalidation after a write reloads the worklist too.
export const workQueries = {
    list: (query: QueryTicketWorklistDTO) => queryOptions({
        queryKey: [TICKET_KEY, "worklist", query],
        queryFn: () => service.worklist(query),
        staleTime: 30_000,
    }),
};

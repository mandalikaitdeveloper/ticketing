import { queryOptions } from "@tanstack/react-query";
import type { QueryTicketReplyDTO } from "@ticketing/shared/ticket/reply/reply.schema";
import { TICKET_KEY } from "../ticket.queries";
import * as service from "./reply.service";

export const REPLY_PAGE_SIZE = 20;
export const REPLY_KEY = "replies";

export const replyQueries = {
    list: (number: number, query: QueryTicketReplyDTO) => queryOptions({
        queryKey: [TICKET_KEY, REPLY_KEY, number, query],
        queryFn: () => service.list(number, query),
        staleTime: 30_000,
    }),
};

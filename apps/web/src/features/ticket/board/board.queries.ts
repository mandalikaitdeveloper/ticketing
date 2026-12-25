import { queryOptions, skipToken } from "@tanstack/react-query";
import type { ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";
import { TICKET_KEY } from "../ticket.queries";
import * as service from "./board.service";

/**
 * The cached board. `readAt` is the time of the GET that answered it. A write answer keeps the `readAt` of the GET before it,
 * so it never counts as a read of a later visit (BR3).
 */
export type BoardRead = ResponseTicketBoardDTO & { readAt: number };

const read = async (number: number): Promise<BoardRead> => ({ ...await service.get(number), readAt: Date.now() });

// Under the ticket root key, so a ticket action (resolve, reassign) also reloads the board and its write window.
export const boardQueries = {
    detail: (number: number, active = true) => queryOptions({
        queryKey: [TICKET_KEY, "board", number],
        queryFn: active ? () => read(number) : skipToken,
        staleTime: 30_000,
        // The tab shows only after an answer of this visit, so a cached answer never skips the request (ui.md).
        refetchOnMount: "always",
        refetchOnWindowFocus: true,
    }),
};

export const boardMutationKey = (number: number) => [TICKET_KEY, "board", number, "write"] as const;

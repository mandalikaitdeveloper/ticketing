import { queryOptions, skipToken } from "@tanstack/react-query";
import type { ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";
import { TICKET_KEY } from "@/features/ticket/ticket.queries";
import { isBoardDenied } from "./board.errors";
import * as service from "./board.service";

/**
 * The cached board. `readAt` is the time of the GET that answered it. A write answer keeps the `readAt` of the GET before it,
 * so it never counts as a read of a later visit (BR3). `null` is a refused read: only a GET answer replaces it, so a later
 * failed GET or a late write answer never brings the board back. `editRefused` is the code of a write that the server refused for the
 * edit right; only a GET answer clears it.
 */
export type BoardRead = (ResponseTicketBoardDTO & { readAt: number; readFailed?: boolean; editRefused?: string }) | null;

const read = async (number: number): Promise<BoardRead> => {
    try {
        return { ...await service.get(number), readAt: Date.now() };
    } catch (error) {
        if (isBoardDenied(error)) return null;
        throw error;
    }
};

// Under the ticket root key, so a ticket action (resolve, reassign) also reloads the board and its write window.
export const boardQueries = {
    detail: (number: number, active = true) => queryOptions({
        queryKey: [TICKET_KEY, "board", number],
        queryFn: active ? () => read(number) : skipToken,
        // A refused read is a cached `null`, not an error: it stays stale, so a window focus asks again (ui.md).
        staleTime: ({ state }) => (state.data === null ? 0 : 30_000),
        // The tab shows only after an answer of this visit, so a cached answer never skips the request (ui.md).
        refetchOnMount: "always",
        refetchOnWindowFocus: true,
    }),
};

export const boardMutationKey = (number: number) => [TICKET_KEY, "board", number, "write"] as const;

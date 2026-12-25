import { queryOptions, skipToken } from "@tanstack/react-query";
import { TICKET_KEY } from "../ticket.queries";
import * as service from "./board.service";

// Under the ticket root key, so a ticket action (resolve, reassign) also reloads the board and its write window.
export const boardQueries = {
    detail: (number: number, active = true) => queryOptions({
        queryKey: [TICKET_KEY, "board", number],
        queryFn: active ? () => service.get(number) : skipToken,
        staleTime: 30_000,
        // The tab shows only after an answer of this visit, so a cached answer never skips the request (ui.md).
        refetchOnMount: "always",
        refetchOnWindowFocus: true,
    }),
};

export const boardMutationKey = (number: number) => [TICKET_KEY, "board", number, "write"] as const;

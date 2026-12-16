import { queryOptions } from "@tanstack/react-query";
import * as meService from "./me.service";

export const ME_KEY = "me";

export const meQueries = {
    /** The identity is a snapshot of the ID token: it cannot change inside one session. */
    session: () =>
        queryOptions({
            queryKey: [ME_KEY, "session"],
            queryFn: () => meService.getSession(),
            staleTime: Infinity,
        }),
};

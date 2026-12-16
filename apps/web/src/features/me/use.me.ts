import { useQuery } from "@tanstack/react-query";
import { meQueries } from "./me.queries";

/** READ — identity of the SSO session. The shell guard already loaded it into the cache. */
export function useMe() {
    return useQuery(meQueries.session());
}

export function useMeRole() {
    return useMe().data?.role;
}

import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import * as service from "./summary.service";
import { SUMMARY_KEY, summaryQueries } from "./summary.queries";

/**
 * Sidebar counters. `enabled` is false when the viewer sees none of the three entries, so no
 * request runs. A route change refetches them (BR6); the router subscription cleans up on unmount.
 */
export function useTicketCounters(enabled: boolean) {
    const client = useQueryClient();
    const router = useRouter();
    useEffect(
        () => router.subscribe("onResolved", () => {
            void client.invalidateQueries({ queryKey: [SUMMARY_KEY, "counters"] });
        }),
        [client, router],
    );
    return useQuery({ ...summaryQueries.counters(), queryFn: enabled ? service.counters : skipToken });
}

/** The four S7 cards. Each card has its own query, so one failure leaves the others with data (AC22). */
export function useSummaryCards() {
    const client = useQueryClient();
    const status = useQuery(summaryQueries.statusCounts());
    const priority = useQuery(summaryQueries.priorityCounts());
    const category = useQuery(summaryQueries.categoryCounts());
    const resolution = useQuery(summaryQueries.resolutionTime());
    const reload = (): Promise<void> => client.refetchQueries({
        predicate: (query) => query.queryKey[0] === SUMMARY_KEY && query.queryKey[1] !== "counters",
    });
    return { status, priority, category, resolution, reload };
}

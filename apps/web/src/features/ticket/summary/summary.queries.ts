import { queryOptions } from "@tanstack/react-query";
import * as service from "./summary.service";

export const SUMMARY_KEY = "ticket-summary";
export const COUNTERS_POLL_MS = 60_000;

// A card has no timer (BR18): it loads on open, on window focus, and on "Muat Ulang".
const card = { staleTime: 0, refetchOnWindowFocus: true } as const;

export const summaryQueries = {
    counters: () => queryOptions({
        queryKey: [SUMMARY_KEY, "counters"],
        queryFn: service.counters,
        ...card,
        refetchInterval: COUNTERS_POLL_MS,
        refetchIntervalInBackground: false,
    }),
    statusCounts: () => queryOptions({ queryKey: [SUMMARY_KEY, "status-counts"], queryFn: service.statusCounts, ...card }),
    priorityCounts: () => queryOptions({ queryKey: [SUMMARY_KEY, "priority-counts"], queryFn: service.priorityCounts, ...card }),
    categoryCounts: () => queryOptions({ queryKey: [SUMMARY_KEY, "category-counts"], queryFn: service.categoryCounts, ...card }),
    resolutionTime: () => queryOptions({ queryKey: [SUMMARY_KEY, "resolution-time"], queryFn: service.resolutionTime, ...card }),
};

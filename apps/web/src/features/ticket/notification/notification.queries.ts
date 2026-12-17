import { queryOptions } from "@tanstack/react-query";
import * as service from "./notification.service";

export const NOTIFICATION_KEY = "notification";
export const NOTIFICATION_POLL_MS = 60_000;

export const notificationQueries = {
    // The poll and the panel open decide the reads (ui.md → List loading mode): no stale time.
    list: () =>
        queryOptions({
            queryKey: [NOTIFICATION_KEY, "list"],
            queryFn: () => service.list(),
            staleTime: 0,
            refetchInterval: NOTIFICATION_POLL_MS,
            refetchIntervalInBackground: false,
            refetchOnWindowFocus: "always",
        }),
};

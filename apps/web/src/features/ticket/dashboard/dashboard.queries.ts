import { queryOptions } from "@tanstack/react-query";
import * as service from "./dashboard.service";

export const DASHBOARD_KEY = "ticket-dashboard";

// A card has no timer (BR11): it loads on open, on window focus, and on "Muat Ulang".
const card = { staleTime: 0, refetchOnWindowFocus: true } as const;

export const dashboardQueries = {
    late: () => queryOptions({ queryKey: [DASHBOARD_KEY, "late"], queryFn: service.late, ...card }),
    workload: () => queryOptions({ queryKey: [DASHBOARD_KEY, "workload"], queryFn: service.workload, ...card }),
    firstResponse: () => queryOptions({ queryKey: [DASHBOARD_KEY, "first-response"], queryFn: service.firstResponse, ...card }),
};

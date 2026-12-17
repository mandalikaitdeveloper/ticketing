import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DASHBOARD_KEY, dashboardQueries } from "./dashboard.queries";

/** The three S12 cards. Each card has its own query, so one failure leaves the others with data. */
export function useDashboardCards() {
    const client = useQueryClient();
    const late = useQuery(dashboardQueries.late());
    const workload = useQuery(dashboardQueries.workload());
    const firstResponse = useQuery(dashboardQueries.firstResponse());
    const reload = (): Promise<void> => client.refetchQueries({ queryKey: [DASHBOARD_KEY] });
    return { late, workload, firstResponse, reload };
}

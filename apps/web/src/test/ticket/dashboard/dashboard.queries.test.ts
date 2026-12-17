import { expect, it } from "vitest";
import { DASHBOARD_KEY, dashboardQueries } from "@/features/ticket/dashboard/dashboard.queries";

it("gives each card its own key under one root, loads fresh, and refetches on focus (BR11)", () => {
    const all = [dashboardQueries.late(), dashboardQueries.workload(), dashboardQueries.firstResponse()];
    expect(all.map((options) => options.queryKey)).toEqual([
        [DASHBOARD_KEY, "late"], [DASHBOARD_KEY, "workload"], [DASHBOARD_KEY, "first-response"],
    ]);
    for (const options of all) {
        expect(options.staleTime).toBe(0);
        expect(options.refetchOnWindowFocus).toBe(true);
        expect(options.refetchInterval).toBeUndefined();
    }
});

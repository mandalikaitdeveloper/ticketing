import { describe, expect, it } from "vitest";
import { SUMMARY_KEY, summaryQueries } from "@/features/ticket/summary/summary.queries";

describe("summary query factory", () => {
    it("gives each card its own key under one root", () => {
        const keys = [
            summaryQueries.counters(), summaryQueries.statusCounts(), summaryQueries.priorityCounts(),
            summaryQueries.categoryCounts(), summaryQueries.resolutionTime(),
        ].map((options) => options.queryKey);
        expect(keys).toEqual([
            [SUMMARY_KEY, "counters"], [SUMMARY_KEY, "status-counts"], [SUMMARY_KEY, "priority-counts"],
            [SUMMARY_KEY, "category-counts"], [SUMMARY_KEY, "resolution-time"],
        ]);
    });

    it("polls the counters every 60 s, only while the tab is visible, and refetches on focus", () => {
        const options = summaryQueries.counters();
        expect(options.refetchInterval).toBe(60_000);
        expect(options.refetchIntervalInBackground).toBe(false);
        expect(options.refetchOnWindowFocus).toBe(true);
        expect(options.staleTime).toBe(0);
    });

    it("loads each card fresh and refetches it on focus, with no timer (BR18)", () => {
        for (const options of [
            summaryQueries.statusCounts(), summaryQueries.priorityCounts(),
            summaryQueries.categoryCounts(), summaryQueries.resolutionTime(),
        ]) {
            expect(options.staleTime).toBe(0);
            expect(options.refetchOnWindowFocus).toBe(true);
            expect(options.refetchInterval).toBeUndefined();
        }
    });
});

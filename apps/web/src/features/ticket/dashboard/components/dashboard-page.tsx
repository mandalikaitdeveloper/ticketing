import { usePageTitle } from "@/components/providers/page-title";
import { Button } from "@/components/ui/button";
import { SummaryCards } from "../../summary/components/summary-cards";
import { useSummaryCards } from "../../summary/use.summary";
import { useDashboardCards } from "../use.dashboard";
import { FirstResponseTile } from "./first-response-tile";
import { LateList, LateTile } from "./late-card";
import { WorkloadList, WorkloadTile } from "./workload-card";

/** Overview page. The four S7 cards stand above the three S12 tiles and the two lists (S7 BR10, S12 BR2). */
export function DashboardPage() {
    usePageTitle("Dasbor IT");
    const summary = useSummaryCards();
    const dashboard = useDashboardCards();
    const busy = [summary.status, summary.priority, summary.category, summary.resolution, dashboard.late, dashboard.workload, dashboard.firstResponse]
        .some((query) => query.isFetching);

    return (
        <div className="flex w-full flex-col gap-5">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                    <h1 className="text-2xl font-bold tracking-tight">Dasbor IT</h1>
                    <p className="text-sm text-muted-foreground">Keterlambatan dan beban kerja tim IT.</p>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void Promise.all([summary.reload(), dashboard.reload()])}
                >
                    {busy ? "Memuat..." : "Muat Ulang"}
                </Button>
            </header>
            <SummaryCards cards={summary} />
            <div className="grid gap-4 md:grid-cols-3">
                <LateTile query={dashboard.late} />
                <WorkloadTile query={dashboard.workload} />
                <FirstResponseTile query={dashboard.firstResponse} />
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
                <LateList query={dashboard.late} />
                <WorkloadList query={dashboard.workload} />
            </div>
        </div>
    );
}

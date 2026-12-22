import { usePageTitle } from "@/components/providers/page-title";
import { Button } from "@/components/ui/button";
import { useSummaryCards } from "../../summary/use.summary";
import { useDashboardCards } from "../use.dashboard";
import { CategoryChart, PriorityChart, ResolutionChart, StatusChart } from "./count-charts";
import { FirstResponseTile } from "./first-response-tile";
import { LateList, LateTile } from "./late-card";
import { ResolutionTile } from "./resolution-tile";
import { OpenTile, WorkloadChart } from "./workload-card";

/** Overview page in three bands: KPI tiles, the late list with the workload chart, four charts (BR16). */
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
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <LateTile query={dashboard.late} />
                <OpenTile query={dashboard.workload} />
                <FirstResponseTile query={dashboard.firstResponse} />
                <ResolutionTile query={summary.resolution} />
            </div>
            <div className="grid items-start gap-4 lg:grid-cols-3">
                <LateList query={dashboard.late} />
                <WorkloadChart query={dashboard.workload} />
            </div>
            <div className="grid items-start gap-4 md:grid-cols-2">
                <StatusChart query={summary.status} />
                <PriorityChart query={summary.priority} />
                <CategoryChart query={summary.category} />
                <ResolutionChart query={summary.resolution} />
            </div>
        </div>
    );
}

import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table/data";
import { usePageTitle } from "@/components/providers/page-title";
import { Can } from "@/components/auth/can";
import { PERMISSIONS } from "@/shared/permissions";
import { useActivityLogTableState, useActivityLogs } from "../use.activity-log";
import { ActivityLogColumns } from "./table/columns";
import { ActivityLogFilterBar } from "./filter-bar";
import { CleanActivityLogDialog } from "./clean-dialog";

export { buildActivityLogQueryParams } from "../activity-log.utils";

// CDP on 2026-12-25 measured a 467 px full-mode minimum with 12 px text and long rows;
// 700 pops in Aktivitas and Email at a 668 px container (AC3, D4).
const ACTIVITY_LOG_POP_IN_THRESHOLD = 700;

export function ActivityLogPage() {
    usePageTitle("Log Aktivitas");

    const [cleanOpen, setCleanOpen] = useState(false);
    const {
        filters,
        queryParams,
        setFilters,
        setSearch,
        setEmail,
        resetFilters,
        setPage,
        setPageSize,
    } = useActivityLogTableState();

    const { data, isLoading } = useActivityLogs(queryParams);
    const columns = useMemo(() => ActivityLogColumns(), []);
    const items = data?.items ?? [];
    const total = data?.total ?? 0;

    return (
        <div className="flex w-full flex-col gap-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl md:text-[28px] font-bold tracking-tight bg-linear-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                        Log Aktivitas
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Riwayat aktivitas sistem (login, perubahan data, pembersihan).
                    </p>
                </div>
                <Can perm={PERMISSIONS.ticketing.activityLogClean}>
                    <Button
                        variant="outline"
                        onClick={() => setCleanOpen(true)}
                        className="border-border h-9 rounded-lg"
                    >
                        <Trash2 className="size-4" /> Bersihkan
                    </Button>
                </Can>
            </div>

            <ActivityLogFilterBar
                filters={filters}
                onChange={setFilters}
                onSearchChange={setSearch}
                onEmailChange={setEmail}
                onReset={resetFilters}
            />

            <Card className="border-border shadow-none">
                <CardContent className="p-4 md:p-6">
                    {isLoading ? (
                        <Skeleton className="h-64 w-full rounded-md" />
                    ) : (
                        <DataTable
                            popInThreshold={ACTIVITY_LOG_POP_IN_THRESHOLD}
                            tableId="activity-log-list"
                            columns={columns}
                            data={items}
                            page={queryParams?.page ?? 1}
                            pageSize={queryParams?.take ?? 20}
                            total={total}
                            onPageChange={setPage}
                            onPageSizeChange={setPageSize}
                        />
                    )}
                </CardContent>
            </Card>

            <CleanActivityLogDialog open={cleanOpen} onClose={() => setCleanOpen(false)} />
        </div>
    );
}

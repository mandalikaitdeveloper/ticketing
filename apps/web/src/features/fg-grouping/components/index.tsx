import { useRouterState } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { usePageTitle } from "@/components/providers/page-title";
import { RouteError } from "@/components/route-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiClientError } from "@/lib/api";
import { isAuthError } from "@/lib/list-page";
import { cn } from "@/lib/utils";
import { hasActiveCriteria } from "../fg-grouping.utils";
import { useFgGroupingAccess, useFgGroupingTableState, useFgGroups } from "../use.fg-grouping";
import { FgGroupingFilterBar } from "./filter-bar";
import { FgGroupingTable } from "./grouped-table";
import { FgGroupingListToolbar } from "./list-toolbar";
import { FgGroupingListSkeleton } from "./skeleton";

const DENIED = new ApiClientError(403, "Anda tidak memiliki izin untuk membuka FG Grouping.");

function Shell({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex w-full flex-col gap-5">
            <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">FG Grouping</h1>
                <p className="text-sm text-muted-foreground">Grup produk jadi dari ERP.</p>
            </div>
            {children}
        </div>
    );
}

export function FgGroupingPage() {
    usePageTitle("FG Grouping");
    const access = useFgGroupingAccess();
    const table = useFgGroupingTableState();
    // No permission, no request: the route guard skips an unloaded user, the API still decides.
    const allowed = access === "allowed";
    const list = useFgGroups(table.queryParams, {
        enabled: allowed,
        onOutOfRange: allowed ? table.recoverPage : undefined,
    });
    // The router loader starts the request before the query does: both mean a page change is running.
    const isNavigating = useRouterState({ select: (state) => state.isLoading });
    const busy = list.isFetching || isNavigating;

    if (access === "pending") {
        return (
            <Shell>
                <FgGroupingListSkeleton />
            </Shell>
        );
    }

    // Access denied: hide the search, the rows, and every retry control. A 401 is not a permission
    // answer: show the same Akses Ditolak view as for a 403.
    if (access === "denied" || (list.isError && isAuthError(list.error))) {
        return (
            <Shell>
                <RouteError error={DENIED} />
            </Shell>
        );
    }

    const body = () => {
        if (list.isError) {
            return (
                <Alert variant="destructive">
                    <AlertTriangle aria-hidden="true" />
                    <AlertTitle>Grup FG Gagal Dimuat</AlertTitle>
                    <AlertDescription>
                        <p>Data grup FG belum dapat dimuat. Coba lagi dalam beberapa saat.</p>
                        <Button variant="outline" size="sm" disabled={busy} onClick={() => void list.refetch()}>
                            Coba Lagi
                        </Button>
                    </AlertDescription>
                </Alert>
            );
        }
        // An empty page beyond the last one is being recovered: no false empty state.
        if (!list.data || list.outOfRange !== null) return <FgGroupingListSkeleton />;

        const { items, total, page, take } = list.data;
        // Zero results of the previous search must not show a message for the new one.
        if (total === 0 && list.isPlaceholderData) return <FgGroupingListSkeleton />;
        // The total decides: zero matches, not an empty page, is the empty state.
        if (total === 0) {
            return (
                <div aria-busy={busy} className={cn("flex flex-col items-center gap-3 py-12 text-center", busy && "opacity-60")}>
                    <p className="text-sm font-semibold text-foreground">
                        {hasActiveCriteria(table.queryParams) ? "Grup FG Tidak Ditemukan" : "Belum Ada Grup FG"}
                    </p>
                </div>
            );
        }
        return (
            <div aria-busy={busy} className={cn("flex flex-col gap-4", busy && "opacity-60")}>
                <FgGroupingTable
                    items={items}
                    page={page}
                    take={take}
                    total={total}
                    onPageChange={table.setPage}
                    onPageSizeChange={table.setPageSize}
                />
            </div>
        );
    };

    return (
        <Shell>
            <Card className="gap-4 rounded-md border-border p-4 shadow-none md:p-6">
                <FgGroupingFilterBar table={table} />
                <FgGroupingListToolbar total={list.data?.total} busy={busy} onReload={() => void list.refetch()} />
                {body()}
            </Card>
        </Shell>
    );
}

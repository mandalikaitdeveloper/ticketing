import { useRouterState } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { ListToolbar } from "@/components/list-toolbar";
import { usePageTitle } from "@/components/providers/page-title";
import { RouteError } from "@/components/route-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTablePagination } from "@/components/ui/table/data-table-pagination";
import { ApiClientError } from "@/lib/api";
import { isAuthError } from "@/lib/list-page";
import { cn } from "@/lib/utils";
import { useWarehouseAccess, useWarehouseTableState, useWarehouses } from "../use.warehouse";
import { hasActiveCriteria } from "../warehouse.utils";
import { WarehouseFilterBar } from "./filter-bar";
import { WarehouseListSkeleton } from "./skeleton";
import { WarehouseCardGrid } from "./warehouse-card-grid";

const DENIED = new ApiClientError(403, "Anda tidak memiliki izin untuk membuka Gudang.");

function Shell({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex w-full flex-col gap-5">
            <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Gudang</h1>
                <p className="text-sm text-muted-foreground">Daftar gudang dari ERP.</p>
            </div>
            {children}
        </div>
    );
}

export function WarehouseListPage() {
    usePageTitle("Gudang");
    const access = useWarehouseAccess();
    const table = useWarehouseTableState();
    // No permission, no request: the route guard skips an unloaded user, the API still decides.
    const allowed = access === "allowed";
    const list = useWarehouses(table.queryParams, {
        enabled: allowed,
        onOutOfRange: allowed ? table.recoverPage : undefined,
    });
    // The router loader starts the request before the query does: both mean a page change is running.
    const isNavigating = useRouterState({ select: (state) => state.isLoading });
    const busy = list.isFetching || isNavigating;

    if (access === "pending") {
        return (
            <Shell>
                <WarehouseListSkeleton />
            </Shell>
        );
    }

    // Access denied: hide the search, the controls, the cards, and every retry control.
    // A 401 is not a permission answer: show the same Akses Ditolak view as for a 403.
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
                    <AlertTitle>Gudang Gagal Dimuat</AlertTitle>
                    <AlertDescription>
                        <p>Data gudang belum dapat dimuat. Coba lagi dalam beberapa saat.</p>
                        <Button variant="outline" size="sm" disabled={busy} onClick={() => void list.refetch()}>
                            Coba Lagi
                        </Button>
                    </AlertDescription>
                </Alert>
            );
        }
        // An empty page beyond the last one is being recovered: no false empty state.
        if (!list.data || list.outOfRange !== null) return <WarehouseListSkeleton />;

        const { items, total, page, take } = list.data;
        // Zero results of the previous criteria must not show a message for the new ones.
        if (total === 0 && list.isPlaceholderData) return <WarehouseListSkeleton />;
        // The total decides: zero matches, not an empty page, is the empty state.
        if (total === 0) {
            return (
                <div aria-busy={busy} className={cn("flex flex-col items-center gap-3 py-12 text-center", busy && "opacity-60")}>
                    <p className="text-sm font-semibold text-foreground">
                        {hasActiveCriteria(table.queryParams) ? "Gudang Tidak Ditemukan" : "Belum Ada Gudang"}
                    </p>
                </div>
            );
        }
        return (
            <div aria-busy={busy} className={cn("flex flex-col gap-4", busy && "opacity-60")}>
                <WarehouseCardGrid items={items} />
                <DataTablePagination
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
                <WarehouseFilterBar table={table} params={table.queryParams} />
                <ListToolbar title="Daftar Gudang" total={list.data?.total} busy={busy} onReload={() => void list.refetch()} />
                {body()}
            </Card>
        </Shell>
    );
}

import { useMemo } from "react";
import { useRouterState } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { usePageTitle } from "@/components/providers/page-title";
import { RouteError } from "@/components/route-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table/data";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { ApiClientError } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ResponseFinishedGoodsDTO } from "@ticketing/shared/finished-goods/finished-goods.schema";
import { isAuthError } from "@/lib/list-page";
import { hasActiveCriteria } from "../finished-goods.utils";
import { useFinishedGoodsAccess, useFinishedGoodsCatalog, useFinishedGoodsTableState } from "../use.finished-goods";
import { FinishedGoodsFilterBar } from "./filter-bar";
import { FinishedGoodsColumns } from "./table/columns";

const DENIED = new ApiClientError(403, "Anda tidak memiliki izin untuk membuka Daftar Produk.");

function PageHeader() {
    return (
        <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Daftar Produk</h1>
            <p className="text-sm text-muted-foreground">Katalog barang jadi dari ERP.</p>
        </div>
    );
}

function Shell({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex w-full flex-col gap-5">
            <PageHeader />
            {children}
        </div>
    );
}

export function FinishedGoodsPage() {
    usePageTitle("Daftar Produk");
    const access = useFinishedGoodsAccess();
    const table = useFinishedGoodsTableState();
    // No permission, no request: the route guard skips an unloaded user, the API still decides.
    const allowed = access === "allowed";
    // One denial state for both reads: a 401 or 403 from either turns both off.
    const { list, options, denied } = useFinishedGoodsCatalog(table.queryParams, {
        allowed,
        onOutOfRange: table.recoverPage,
    });
    // The router loader starts the request before the query does: both mean a page change is running.
    const isNavigating = useRouterState({ select: (state) => state.isLoading });
    const busy = list.isFetching || isNavigating;
    const columns = useMemo(() => FinishedGoodsColumns(), []);

    if (access === "pending") {
        return (
            <Shell>
                <TableSkeleton />
            </Shell>
        );
    }

    // Access denied: hide the search, the filters, the rows, and every retry control.
    if (access === "denied" || denied) {
        const error = isAuthError(list.error) ? list.error : isAuthError(options.error) ? options.error : DENIED;
        // A 401 is not a permission answer: show the same Akses Ditolak view as for a 403.
        return (
            <Shell>
                <RouteError error={error instanceof ApiClientError && error.status === 403 ? error : DENIED} />
            </Shell>
        );
    }

    const body = () => {
        if (list.isError) {
            return (
                <Alert variant="destructive">
                    <AlertTriangle aria-hidden="true" />
                    <AlertTitle>Produk Gagal Dimuat</AlertTitle>
                    <AlertDescription>
                        <p>Katalog produk belum dapat dimuat. Coba lagi dalam beberapa saat.</p>
                        <Button variant="outline" size="sm" disabled={busy} onClick={() => void list.refetch()}>
                            Coba Lagi
                        </Button>
                    </AlertDescription>
                </Alert>
            );
        }
        // An empty page beyond the last one is being recovered: no false empty state.
        if (!list.data || list.outOfRange !== null) return <TableSkeleton />;

        const { items, total, page, take } = list.data;
        // Zero results of the previous criteria must not show a message for the new ones.
        if (total === 0 && list.isPlaceholderData) return <TableSkeleton />;
        // The total decides: zero matches, not an empty page, is the empty state.
        if (total === 0) {
            return (
                <div aria-busy={busy} className={cn("flex flex-col items-center gap-3 py-12 text-center", busy && "opacity-60")}>
                    <p className="text-sm font-semibold text-foreground">
                        {hasActiveCriteria(table.queryParams) ? "Produk Tidak Ditemukan" : "Belum Ada Produk"}
                    </p>
                </div>
            );
        }
        return (
            <div aria-busy={busy} className={cn("flex flex-col gap-3", busy && "opacity-60")}>
                <DataTable
                    tableId="finished-goods-table"
                    columns={columns}
                    data={items}
                    page={page}
                    pageSize={take}
                    total={total}
                    onPageChange={table.setPage}
                    onPageSizeChange={table.setPageSize}
                    stickyFirstColumn
                    getRowId={(row: ResponseFinishedGoodsDTO) => row.slug}
                />
            </div>
        );
    };

    return (
        <Shell>
            <Card className="rounded-md border-border shadow-none">
                <CardHeader className="p-4 md:p-6">
                    <FinishedGoodsFilterBar table={table} params={table.queryParams} options={options} />
                </CardHeader>
                <CardContent className="border-t border-border p-4 md:p-6">{body()}</CardContent>
            </Card>
        </Shell>
    );
}

import { useRouterState } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { ListToolbar } from "@/components/list-toolbar";
import { usePageTitle } from "@/components/providers/page-title";
import { RouteError } from "@/components/route-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiClientError } from "@/lib/api";
import { isAuthError } from "@/lib/list-page";
import { cn } from "@/lib/utils";
import { hasActiveCriteria } from "../outlet.utils";
import { useOutletAccess, useOutletTableState, useOutlets } from "../use.outlet";
import { OutletFilterBar } from "./filter-bar";
import { OutletTable } from "./outlet-table";
import { OutletListSkeleton } from "./skeleton";

const DENIED = new ApiClientError(403, "Anda tidak memiliki izin untuk membuka Outlet.");

function Shell({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex w-full flex-col gap-5">
            <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Outlet</h1>
                <p className="text-sm text-muted-foreground">Daftar outlet dari ERP.</p>
            </div>
            {children}
        </div>
    );
}

export function OutletListPage() {
    usePageTitle("Outlet");
    const access = useOutletAccess();
    const table = useOutletTableState();
    // No permission, no request: the route guard skips an unloaded user, the API still decides.
    const allowed = access === "allowed";
    const list = useOutlets(table.queryParams, {
        enabled: allowed,
        onOutOfRange: allowed ? table.recoverPage : undefined,
    });
    // The router loader starts the request before the query does: both mean a page change is running.
    const isNavigating = useRouterState({ select: (state) => state.isLoading });
    const busy = list.isFetching || isNavigating;

    if (access === "pending") {
        return (
            <Shell>
                <OutletListSkeleton />
            </Shell>
        );
    }

    // Access denied: hide the search, the controls, the rows, and every retry control.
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
                    <AlertTitle>Outlet Gagal Dimuat</AlertTitle>
                    <AlertDescription>
                        <p>Data outlet belum dapat dimuat. Coba lagi dalam beberapa saat.</p>
                        <Button variant="outline" size="sm" disabled={busy} onClick={() => void list.refetch()}>
                            Coba Lagi
                        </Button>
                    </AlertDescription>
                </Alert>
            );
        }
        // An empty page beyond the last one is being recovered: no false empty state.
        if (!list.data || list.outOfRange !== null) return <OutletListSkeleton />;

        // Zero results of the previous criteria must not show a message for the new ones.
        if (list.data.total === 0 && list.isPlaceholderData) return <OutletListSkeleton />;
        // The total decides: zero matches, not an empty page, is the empty state.
        if (list.data.total === 0) {
            const filtered = hasActiveCriteria(table.queryParams);
            return (
                <div aria-busy={busy} className={cn("flex flex-col items-center gap-3 py-12 text-center", busy && "opacity-60")}>
                    <p className="text-sm font-semibold text-foreground">{filtered ? "Outlet Tidak Ditemukan" : "Belum Ada Outlet"}</p>
                    <p className="text-sm text-muted-foreground">
                        {filtered ? "Ubah kata kunci atau tipe, atau klik Atur Ulang." : "Outlet dari ERP akan tampil di sini."}
                    </p>
                </div>
            );
        }
        return (
            <div aria-busy={busy} className={cn("flex flex-col gap-3", busy && "opacity-60")}>
                <OutletTable
                    data={list.data}
                    sort={table.queryParams}
                    onSort={table.setSort}
                    onPageChange={table.setPage}
                    onPageSizeChange={table.setPageSize}
                />
            </div>
        );
    };

    return (
        <Shell>
            <Card className="gap-4 rounded-md border-border p-4 shadow-none md:p-6">
                <OutletFilterBar table={table} params={table.queryParams} />
                <ListToolbar title="Daftar Outlet" total={list.data?.total} busy={busy} onReload={() => void list.refetch()} />
                {body()}
            </Card>
        </Shell>
    );
}

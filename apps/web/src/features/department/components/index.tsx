import { useCallback, useMemo, useRef, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import type { ResponseDepartmentDTO } from "@ticketing/shared/department/department.schema";
import { Can } from "@/components/auth/can";
import { usePageTitle } from "@/components/providers/page-title";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { DataTable } from "@/components/ui/table/data";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { isAuthError, outOfRangePage } from "@/lib/list-page";
import { formatNumber } from "@/lib/utils";
import { PERMISSIONS } from "@/shared/permissions";
import { useDepartments, useDepartmentTableState } from "../use.department";
import { DepartmentRenameDialog } from "./rename-dialog";
import { departmentColumns } from "./table/columns";

const PAGE_LENGTH = [10, 20, 50, 100];

export function DepartmentList() {
    usePageTitle("Departemen");
    const table = useDepartmentTableState();
    const { data, error, isPending, isError, refetch } = useDepartments(table.queryParams);
    const [department, setDepartment] = useState<ResponseDepartmentDTO | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const renameTrigger = useRef<HTMLButtonElement>(null);
    const searchInput = useRef<HTMLInputElement>(null);
    const columns = useMemo(() => departmentColumns((selected, trigger) => {
        renameTrigger.current = trigger;
        setDepartment(selected);
    }), []);
    const restoreFocus = useCallback((event: Event) => {
        event.preventDefault();
        const trigger = renameTrigger.current;
        (trigger?.isConnected ? trigger : searchInput.current)?.focus();
    }, []);

    if (isAuthError(error)) throw error;

    async function refresh() {
        setRefreshing(true);
        try {
            await refetch();
        } finally {
            setRefreshing(false);
        }
    }

    const recoveryPage = data && outOfRangePage(data);
    const toolbar = (
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
                Departemen {data && <span className="font-normal tabular-nums text-muted-foreground" aria-live="polite">({formatNumber(data.total)})</span>}
            </h2>
            <Button type="button" size="sm" variant="ghost" onClick={refresh} disabled={refreshing}>
                <RefreshCw aria-hidden="true" /> {refreshing ? "Memuat ulang..." : "Muat Ulang"}
            </Button>
        </div>
    );

    return (
        <div className="flex min-w-0 flex-col gap-4">
            <header>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Departemen</h1>
                <p className="text-sm text-muted-foreground">Ticketing membuat departemen otomatis dari divisi ERP.</p>
            </header>
            <div className="flex flex-wrap items-center gap-2">
                <InputGroup className="w-full bg-card sm:max-w-xs">
                    <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
                    <InputGroupInput ref={searchInput} aria-label="Cari departemen" placeholder="Cari departemen"
                        value={table.search} maxLength={100} onChange={(event) => table.setSearch(event.target.value)} />
                </InputGroup>
                {table.search && <Button type="button" size="sm" variant="ghost" onClick={() => table.setSearch("")}>Atur Ulang</Button>}
            </div>

            <section aria-label="Daftar departemen" className="space-y-3">
                {data?.items.length ? (
                    <DataTable columns={columns} data={data.items} total={data.total} page={data.page} pageSize={data.take}
                        pageLength={PAGE_LENGTH} onPageChange={table.setPage} onPageSizeChange={table.setPageSize}
                        getRowId={(row) => row.id} renderToolbar={() => toolbar} virtualize={false} />
                ) : (
                    <>
                        {toolbar}
                        {isPending ? <TableSkeleton /> : !isError && (
                            <div className="space-y-2 rounded-md border bg-card p-6 text-center" role="status">
                                {recoveryPage ? (
                                    <>
                                        <p className="font-semibold">Halaman ini tidak berisi departemen</p>
                                        <Button type="button" size="sm" variant="outline" onClick={() => table.setPage(recoveryPage)}>
                                            Kembali ke halaman {formatNumber(recoveryPage)}
                                        </Button>
                                    </>
                                ) : (
                                    <>
                                        <p className="font-semibold">{table.queryParams.search ? "Departemen tidak ditemukan" : "Belum ada departemen"}</p>
                                        <p className="text-sm text-muted-foreground">
                                            {table.queryParams.search ? "Ubah pencarian." : "Ticketing membuat departemen saat orang dari satu divisi ERP masuk untuk pertama kali."}
                                        </p>
                                    </>
                                )}
                            </div>
                        )}
                    </>
                )}
                {isError && (
                    <div role="alert" className="space-y-2 rounded-md border bg-card p-6 text-center">
                        <p className="font-semibold">Departemen tidak dapat dimuat</p>
                        <Button type="button" size="sm" variant="outline" onClick={refresh} disabled={refreshing}>Coba Lagi</Button>
                    </div>
                )}
            </section>
            {department && (
                <Can perm={PERMISSIONS.ticketing.departmentManage}>
                    <DepartmentRenameDialog department={department} onClose={() => setDepartment(null)} onCloseAutoFocus={restoreFocus} />
                </Can>
            )}
        </div>
    );
}

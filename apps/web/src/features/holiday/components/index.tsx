import { useMemo, useState } from "react";
import { CalendarX, Plus, RefreshCw, TriangleAlert } from "lucide-react";
import { usePageTitle } from "@/components/providers/page-title";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Can } from "@/components/auth/can";
import { SelectFilter } from "@/components/ui/form/select";
import { DataTable } from "@/components/ui/table/data";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { PERMISSIONS } from "@/shared/permissions";
import type { ResponseHolidayItemDTO } from "@ticketing/shared/holiday/holiday.schema";
import { holidayYearOptions, missingYearMessage } from "../holiday.labels";
import { useHolidays, useHolidayTableState } from "../use.holiday";
import { HolidayColumns } from "./table/columns";
import { HolidayAddDialog } from "./holiday-add-dialog";
import { HolidayRenameDialog } from "./holiday-rename-dialog";
import { HolidayDeleteDialog } from "./holiday-delete-dialog";

const NO_ITEMS: ResponseHolidayItemDTO[] = [];

export function HolidayPage() {
    usePageTitle("Hari Libur");
    const table = useHolidayTableState();
    const { data, isLoading, isFetching, isError, refetch } = useHolidays(table.queryParams);
    const [addOpen, setAddOpen] = useState(false);
    const [renameTarget, setRenameTarget] = useState<ResponseHolidayItemDTO | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<ResponseHolidayItemDTO | null>(null);
    const columns = useMemo(() => HolidayColumns({ onRename: setRenameTarget, onDelete: setDeleteTarget }), []);

    const items = data?.items ?? NO_ITEMS;
    const year = data?.year ?? table.queryParams.year;
    const years = data?.years ?? [];

    return (
        <div className="flex w-full flex-col gap-5">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">Hari Libur</h1>
                    <p className="text-sm text-muted-foreground">
                        Hari libur tidak dihitung sebagai hari kerja. Perubahan berlaku untuk perhitungan berikutnya. Waktu yang sudah tersimpan di tiket tidak berubah.
                    </p>
                </div>
                <Can perm={PERMISSIONS.ticketing.holidayManage}>
                    <Button size="sm" className="font-bold shadow-none" onClick={() => setAddOpen(true)}>
                        <Plus aria-hidden="true" className="mr-2 size-4" /> Tambah Hari Libur
                    </Button>
                </Can>
            </div>

            {data?.missing_years.map((missing) => (
                <Alert key={missing} className="border-warning/25 bg-warning/10 text-warning">
                    <TriangleAlert aria-hidden="true" />
                    <AlertDescription className="text-warning">{missingYearMessage(missing, years)}</AlertDescription>
                </Alert>
            ))}

            <Card className="rounded-md border-border shadow-none">
                <CardHeader className="p-4 md:p-6">
                    <div className="flex items-center gap-3">
                        <span className="text-[10px] font-extrabold uppercase text-muted-foreground">Tahun</span>
                        <SelectFilter
                            className="w-32"
                            aria-label="Tahun"
                            value={year}
                            options={holidayYearOptions(years)}
                            placeholder="Pilih tahun"
                            disabled={years.length === 0}
                            onChange={(value) => void table.setYear(Number(value))}
                        />
                    </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 border-t border-border p-6">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-foreground">
                            Hari Libur <span className="ml-1 font-normal tabular-nums text-muted-foreground">({items.length})</span>
                        </h2>
                        <Button variant="ghost" size="xs" className="text-muted-foreground" disabled={isFetching} onClick={() => void refetch()}>
                            <RefreshCw aria-hidden="true" className="size-3.5" /> Muat Ulang
                        </Button>
                    </div>
                    {isError ? (
                        <div role="alert" className="flex flex-col items-center gap-2 py-10 text-center">
                            <p className="text-sm font-semibold text-foreground">Hari libur tidak dapat dimuat</p>
                            <Button variant="outline" size="sm" onClick={() => void refetch()}>Coba Lagi</Button>
                        </div>
                    ) : isLoading ? (
                        <TableSkeleton />
                    ) : items.length === 0 ? (
                        <div className="flex flex-col items-center gap-2 py-10 text-center">
                            <CalendarX aria-hidden="true" className="size-8 text-muted-foreground" />
                            <p className="text-sm font-semibold text-foreground">Belum ada hari libur tahun {year}</p>
                            <p className="text-xs text-muted-foreground">Tambahkan hari libur nasional, cuti bersama, dan cuti perusahaan.</p>
                            <Can perm={PERMISSIONS.ticketing.holidayManage}>
                                <Button variant="secondary" size="sm" onClick={() => setAddOpen(true)}>Tambah Hari Libur</Button>
                            </Can>
                        </div>
                    ) : (
                        <DataTable
                            tableId="holiday-table"
                            persistState={false}
                            showPagination={false}
                            columns={columns}
                            data={items}
                            page={1}
                            pageSize={items.length}
                            total={items.length}
                            onPageChange={() => undefined}
                            onPageSizeChange={() => undefined}
                            getRowId={(row: ResponseHolidayItemDTO) => row.date}
                        />
                    )}
                </CardContent>
            </Card>

            {addOpen && <HolidayAddDialog year={year === undefined ? undefined : Number(year)} onOpenChange={setAddOpen} />}
            {renameTarget && <HolidayRenameDialog holiday={renameTarget} onOpenChange={(open) => { if (!open) setRenameTarget(null); }} />}
            {deleteTarget && <HolidayDeleteDialog holiday={deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }} />}
        </div>
    );
}

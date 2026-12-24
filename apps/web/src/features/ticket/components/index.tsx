import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { RefreshCw, Search } from "lucide-react";
import { TICKET_STATUS, TICKET_TYPE, type TicketStatusDTO, type TicketTypeDTO } from "@ticketing/shared/enums";
import { Can } from "@/components/auth/can";
import { usePageTitle } from "@/components/providers/page-title";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataTable } from "@/components/ui/table/data";
import { DataTablePagination } from "@/components/ui/table/data-table-pagination";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { isAuthError, outOfRangePage } from "@/lib/list-page";
import { formatNumber } from "@/lib/utils";
import { PERMISSIONS } from "@/shared/permissions";
import { TICKET_STATUS_LABELS, TICKET_TYPE_LABELS } from "../ticket.labels";
import { useTickets, useTicketTableState } from "../use.ticket";
import { RequesterStatusCell, ticketColumns, TicketRowLink } from "./table/columns";

// CDP on 2026-12-25 measured an 871 px full-mode minimum with 12 px text and long rows.
const TICKET_LIST_POP_IN_THRESHOLD = 900;
const PAGE_LENGTH = [10, 20, 50, 100];

function TicketFilter<Value extends string>({ label, value, options, labels, onChange }: {
    label: string; value: Value | undefined; options: readonly Value[];
    labels: Record<Value, string>; onChange: (value: Value | undefined) => void;
}) {
    return (
        <Select value={value ?? "all"} onValueChange={(next) => onChange(options.find((option) => option === next))}>
            <SelectTrigger aria-label={label} className="w-full sm:w-auto"><SelectValue /></SelectTrigger>
            <SelectContent>
                <SelectItem value="all">{label}</SelectItem>
                {options.map((option) => <SelectItem value={option} key={option}>{labels[option]}</SelectItem>)}
            </SelectContent>
        </Select>
    );
}

export function TicketList() {
    usePageTitle("Tiket Saya");
    const table = useTicketTableState();
    const { data, error, isPending, isError, refetch } = useTickets(table.query);
    const [refreshing, setRefreshing] = useState(false);
    const filtered = Boolean(table.query.search || table.query.status || table.query.type);
    const recoveryPage = data && outOfRangePage(data);

    if (isAuthError(error)) throw error;

    async function refresh() {
        setRefreshing(true);
        try { await refetch(); } finally { setRefreshing(false); }
    }

    return (
        <div className="flex min-w-0 flex-col gap-4">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Tiket Saya</h1>
                    <p className="text-sm text-muted-foreground">Tiket yang Anda buat.</p>
                </div>
                <Can perm={PERMISSIONS.ticketing.ticketCreate}>
                    <Button asChild><Link to="/ticket/new">Buat Tiket</Link></Button>
                </Can>
            </header>
            <div className="flex flex-wrap items-center gap-2">
                <InputGroup className="w-full bg-card sm:max-w-xs">
                    <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
                    <InputGroupInput aria-label="Cari tiket" placeholder="Cari tiket" maxLength={100}
                        value={table.search} onChange={(event) => table.setSearch(event.target.value)} />
                </InputGroup>
                <TicketFilter<TicketStatusDTO> label="Semua status" value={table.query.status} options={TICKET_STATUS}
                    labels={TICKET_STATUS_LABELS} onChange={table.setStatus} />
                <TicketFilter<TicketTypeDTO> label="Semua jenis permintaan" value={table.query.type} options={TICKET_TYPE}
                    labels={TICKET_TYPE_LABELS} onChange={table.setType} />
                {filtered && <Button type="button" variant="ghost" onClick={() => void table.reset()}>Atur Ulang</Button>}
            </div>
            <section className="space-y-3" aria-label="Daftar tiket">
                <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold" aria-live="polite">Tiket{data ? ` (${formatNumber(data.total)})` : ""}</h2>
                    <Button type="button" size="sm" variant="ghost" onClick={() => void refresh()} disabled={refreshing}>
                        <RefreshCw aria-hidden="true" />{refreshing ? "Memuat ulang..." : "Muat Ulang"}
                    </Button>
                </div>
                {isPending && <TableSkeleton />}
                {isError && (
                    <div role="alert" className="space-y-2 rounded-md border bg-card p-5 text-center">
                        <p className="font-semibold">Tiket tidak dapat dimuat</p>
                        <Button type="button" variant="outline" onClick={() => void refresh()} disabled={refreshing}>Coba Lagi</Button>
                    </div>
                )}
                {data?.items.length ? (
                    <>
                        <div className="hidden md:block">
                            <DataTable popInThreshold={TICKET_LIST_POP_IN_THRESHOLD} columns={ticketColumns} data={data.items} total={data.total} page={data.page} pageSize={data.take}
                                onPageChange={table.setPage} onPageSizeChange={table.setPageSize} pageLength={PAGE_LENGTH}
                                getRowId={(row) => String(row.number)} renderToolbar={() => null} virtualize={false} />
                        </div>
                        <div className="space-y-2 md:hidden">
                            <ul className="divide-y rounded-md border bg-card">
                                {data.items.map((row) => (
                                    <li key={row.number} className="flex items-start justify-between gap-3 p-3">
                                        <TicketRowLink row={row} />
                                        <RequesterStatusCell status={row.status} />
                                    </li>
                                ))}
                            </ul>
                            <DataTablePagination page={data.page} take={data.take} total={data.total} pageLength={PAGE_LENGTH}
                                onPageChange={table.setPage} onPageSizeChange={table.setPageSize} />
                        </div>
                    </>
                ) : data && !isError && (
                    <div role="status" className="space-y-2 rounded-md border bg-card p-6 text-center">
                        <p className="font-semibold">{recoveryPage ? "Halaman ini tidak berisi tiket" : filtered ? "Tiket tidak ditemukan" : "Belum ada tiket"}</p>
                        {recoveryPage ? (
                            <Button type="button" variant="outline" onClick={() => void table.setPage(recoveryPage)}>Kembali ke halaman {recoveryPage}</Button>
                        ) : (
                            <>
                                <p className="text-sm text-muted-foreground">{filtered ? "Ubah pencarian atau filter." : "Buat tiket untuk meminta bantuan tim IT."}</p>
                                {!filtered && <Can perm={PERMISSIONS.ticketing.ticketCreate}>
                                    <Button asChild variant="outline"><Link to="/ticket/new">Buat Tiket</Link></Button>
                                </Can>}
                            </>
                        )}
                    </div>
                )}
            </section>
        </div>
    );
}

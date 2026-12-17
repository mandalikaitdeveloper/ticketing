import { TICKET_PRIORITY, TICKET_STATUS, TICKET_TYPE } from "@ticketing/shared/enums";
import type { ResponseTicketChangeDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { isAuthError, outOfRangePage } from "@/lib/list-page";
import { ParseDate } from "@/lib/utils";
import { TICKET_CHANGE_LABELS, TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS, TICKET_TYPE_LABELS } from "../ticket.labels";
import { useTicketChanges } from "../use.ticket";

const pageSize = 20;
const fields = {
    title: "Judul", description: "Deskripsi", type: "Jenis", category: "Kategori", assignee: "Staf IT",
    priority: "Prioritas", target_at: "Target", status: "Status", reason: "Alasan",
} as const;
// `answered` shows the old and the new target, `priority_dropped` the levels, `closed_no_response` the reason (work, automation ui.md).
const displayedChanges = new Set([
    "edited", "assigned", "reassigned", "rejected", "reclassified", "reprioritized", "answered", "priority_dropped", "closed_no_response",
]);

function valueLabel(field: keyof typeof fields, value: unknown): string {
    if ((field === "category" || field === "assignee") && typeof value === "object" && value && "name" in value && typeof value.name === "string") {
        return value.name;
    }
    if (field === "type") {
        const type = TICKET_TYPE.find((option) => option === value);
        if (type) return TICKET_TYPE_LABELS[type];
    }
    if (field === "priority") {
        const priority = TICKET_PRIORITY.find((option) => option === value);
        if (priority) return TICKET_PRIORITY_LABELS[priority];
    }
    if (field === "status") {
        const status = TICKET_STATUS.find((option) => option === value);
        if (status) return TICKET_STATUS_LABELS[status];
    }
    if (field === "target_at" && typeof value === "string" && !Number.isNaN(Date.parse(value))) return ParseDate(value);
    return typeof value === "string" ? value : "–";
}

function ChangedFields({ change }: { change: ResponseTicketChangeDTO }) {
    if (!displayedChanges.has(change.type)) return null;
    const fieldsShown = (Object.keys(fields) as (keyof typeof fields)[]).filter((field) => Object.hasOwn(change.after, field));
    return (
        <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
            {fieldsShown.map((field) => (
                <li key={field} className="whitespace-normal break-words">
                    <span className="font-medium">{fields[field]} </span>
                    <span>{valueLabel(field, change.before?.[field])} → {valueLabel(field, change.after[field])}</span>
                </li>
            ))}
        </ul>
    );
}

export function TicketHistory({ number, page, onPageChange }: { number: number; page: number; onPageChange: (page: number) => void }) {
    const history = useTicketChanges(number, { page, take: pageSize });
    if (isAuthError(history.error)) throw history.error;
    const data = history.data;
    const recoveryPage = data && outOfRangePage(data);

    return (
        <section id="riwayat" className="scroll-mt-4 space-y-3 rounded-md border bg-card p-4">
            <h2 className="font-semibold">Riwayat</h2>
            {history.isPending && <Skeleton className="h-24 w-full" />}
            {history.isError && (
                <div role="alert" className="space-y-2">
                    <p>Riwayat tidak dapat dimuat</p>
                    <Button type="button" variant="outline" disabled={history.isFetching} onClick={() => void history.refetch()}>Coba lagi</Button>
                </div>
            )}
            {!history.isError && recoveryPage ? (
                <Button type="button" variant="outline" onClick={() => onPageChange(recoveryPage)}>Kembali ke halaman {recoveryPage}</Button>
            ) : data && !history.isError && (
                <>
                    <Table>
                        <TableHeader><TableRow><TableHead>Perubahan</TableHead><TableHead>Oleh</TableHead><TableHead>Waktu</TableHead></TableRow></TableHeader>
                        <TableBody>{data.items.map((change) => (
                            <TableRow key={change.version}>
                                <TableCell className="whitespace-normal"><span className="font-medium">{TICKET_CHANGE_LABELS[change.type]}</span><ChangedFields change={change} /></TableCell>
                                <TableCell className="whitespace-normal">{change.actor?.name ?? "Sistem"}</TableCell>
                                <TableCell className="whitespace-normal">{ParseDate(change.created_at)}</TableCell>
                            </TableRow>
                        ))}</TableBody>
                    </Table>
                    {data.total > pageSize && (
                        <nav aria-label="Halaman riwayat" className="flex flex-wrap items-center justify-end gap-2">
                            <Button type="button" size="sm" variant="outline" disabled={data.page === 1}
                                onClick={() => onPageChange(data.page - 1)}>Sebelumnya</Button>
                            <span className="text-xs text-muted-foreground">{data.page} / {Math.ceil(data.total / pageSize)}</span>
                            <Button type="button" size="sm" variant="outline" disabled={data.page * pageSize >= data.total}
                                onClick={() => onPageChange(data.page + 1)}>Berikutnya</Button>
                        </nav>
                    )}
                </>
            )}
        </section>
    );
}

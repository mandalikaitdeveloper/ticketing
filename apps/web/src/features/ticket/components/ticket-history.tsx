import { TICKET_PRIORITY, TICKET_STATUS, TICKET_TYPE } from "@ticketing/shared/enums";
import type { ResponseTicketChangeDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { isAuthError, outOfRangePage } from "@/lib/list-page";
import { ParseDate, ParseDateMilliseconds, ParseDateSeconds } from "@/lib/utils";
import { helperNames, TICKET_CHANGE_LABELS, TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS, TICKET_TYPE_LABELS } from "../ticket.labels";
import { useTicketChanges } from "../use.ticket";

const pageSize = 20;
const fields = {
    title: "Judul", description: "Deskripsi", type: "Jenis", category: "Kategori", assignee: "Staf IT",
    // The one row label with a colon: ui.md → Riwayat writes "Pendamping: Andi, Citra → Andi, Dewi" (AC105).
    helpers: "Pendamping:",
    // The start sits before the finish. "Mulai diproses" (the actual start) is its own row type and shows no field.
    priority: "Prioritas", planned_start_at: "Target Mulai", target_at: "Target Selesai", status: "Status", reason: "Alasan",
} as const;
const momentFields = new Set<keyof typeof fields>(["planned_start_at", "target_at"]);
// `answered` shows the old and the new target, `priority_dropped` the levels, `closed_no_response` the reason (work, automation ui.md).
const displayedChanges = new Set([
    "edited", "assigned", "reassigned", "rejected", "reclassified", "reprioritized", "answered", "priority_dropped", "closed_no_response",
]);

/** The names of a helper list of a history row. A missing or malformed list reads as empty. */
function helperList(value: unknown): { name: string }[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => (typeof item === "object" && item && "name" in item && typeof item.name === "string" ? [{ name: item.name }] : []));
}

function valueLabel(field: keyof typeof fields, value: unknown): string {
    if (field === "helpers") return helperNames(helperList(value));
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
    if (momentFields.has(field) && typeof value === "string" && !Number.isNaN(Date.parse(value))) return ParseDate(value);
    return typeof value === "string" ? value : "–";
}

const isMoment = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));

/**
 * The two texts of one changed field, or null when nothing changed. The API compares a target or a start by the
 * millisecond and the screen shows the minute, so two moments inside one minute would read "10.00 → 10.00": show the
 * seconds then (QA r2), and the milliseconds inside one second (target-start QA Q2). The same instant on both sides is no
 * change: hide the line.
 */
function fieldTexts(field: keyof typeof fields, before: unknown, after: unknown): [string, string] | null {
    if (momentFields.has(field) && isMoment(before) && isMoment(after)) {
        if (Date.parse(before) === Date.parse(after)) return null;
        if (ParseDateSeconds(before) === ParseDateSeconds(after)) return [ParseDateMilliseconds(before), ParseDateMilliseconds(after)];
        if (ParseDate(before) === ParseDate(after)) return [ParseDateSeconds(before), ParseDateSeconds(after)];
    }
    return [valueLabel(field, before), valueLabel(field, after)];
}

function ChangedFields({ change }: { change: ResponseTicketChangeDTO }) {
    if (!displayedChanges.has(change.type)) return null;
    const lines = (Object.keys(fields) as (keyof typeof fields)[])
        .filter((field) => Object.hasOwn(change.after, field))
        .flatMap((field) => {
            const texts = fieldTexts(field, change.before?.[field], change.after[field]);
            return texts ? [{ field, texts }] : [];
        });
    if (lines.length === 0) return null;
    return (
        <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
            {lines.map(({ field, texts }) => (
                <li key={field} className="whitespace-normal break-words">
                    <span className="font-medium">{fields[field]} </span>
                    <span>{texts[0]} → {texts[1]}</span>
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
        <section className="space-y-3 rounded-md border bg-card p-4">
            <h2 className="font-semibold">Riwayat</h2>
            {history.isPending && <Skeleton className="h-24 w-full" />}
            {history.isError && (
                <div role="alert" className="space-y-2">
                    <p>Riwayat tidak dapat dimuat</p>
                    <Button type="button" variant="outline" disabled={history.isFetching} onClick={() => void history.refetch()}>Coba Lagi</Button>
                </div>
            )}
            {!history.isError && recoveryPage ? (
                <Button type="button" variant="outline" onClick={() => onPageChange(recoveryPage)}>Kembali ke halaman {recoveryPage}</Button>
            ) : data && !history.isError && (
                <>
                    <Table className="max-md:block">
                        <TableHeader className="max-md:sr-only"><TableRow><TableHead>Perubahan</TableHead><TableHead>Oleh</TableHead><TableHead>Waktu</TableHead></TableRow></TableHeader>
                        <TableBody className="max-md:block max-md:pl-1.5">{data.items.map((change) => (
                            <TableRow key={change.version}
                                className="group max-md:relative max-md:flex max-md:flex-wrap max-md:gap-x-2 max-md:gap-y-1 max-md:border-b-0 max-md:pb-5 max-md:pl-5 max-md:last:pb-0 max-md:hover:bg-transparent">
                                <TableCell className="whitespace-normal max-md:w-full max-md:p-0 max-md:text-sm max-md:wrap-anywhere">
                                    <span aria-hidden="true" className="absolute top-2 left-0 h-full border-l group-last:hidden md:hidden" />
                                    <span aria-hidden="true" className="absolute top-1.5 -left-1 size-2.5 rounded-full bg-primary md:hidden" />
                                    <span className="font-medium">{TICKET_CHANGE_LABELS[change.type]}</span>
                                    <ChangedFields change={change} />
                                </TableCell>
                                <TableCell className="whitespace-normal max-md:p-0 max-md:text-xs max-md:wrap-anywhere">{change.actor?.name ?? "Sistem"}</TableCell>
                                <TableCell className="whitespace-normal max-md:p-0 max-md:text-xs max-md:text-muted-foreground">{ParseDate(change.created_at)}</TableCell>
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

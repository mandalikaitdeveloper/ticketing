import { Link } from "@tanstack/react-router";
import type { ResponseTicketItemDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Badge } from "@/components/ui/badge";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { cn, ParseDate } from "@/lib/utils";
import { formatWaitMoment, TICKET_PRIORITY_LABELS, TICKET_TYPE_LABELS, ticketNumber } from "../../ticket.labels";
import { TicketStatusPill } from "../status-pill";
import { TargetMarkPill } from "../target-mark-pill";

export function TicketRowLink({ row, stretch }: { row: Pick<ResponseTicketItemDTO, "number" | "title">; stretch?: boolean }) {
    return (
        <Link to="/ticket/$number" params={{ number: String(row.number) }}
            className={cn("block min-w-0 whitespace-normal break-words text-sm font-semibold text-primary hover:underline",
                stretch && "focus-visible:outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring")}>
            {ticketNumber(row.number)}{stretch && " "}
            <span className="block font-normal text-foreground">{row.title}</span>
        </Link>
    );
}

/** The Requester's status cell: a `waiting_requester` row also asks for an answer (work ui.md → Tiket Saya, AC68). */
export function RequesterStatusCell({ status }: { status: ResponseTicketItemDTO["status"] }) {
    return (
        <span className="flex flex-wrap items-center gap-2">
            <TicketStatusPill status={status} />
            {status === "waiting_requester" && <Badge variant="outline" className="border-primary/25 bg-primary/10 text-primary">Perlu tanggapan Anda</Badge>}
        </span>
    );
}

export const ticketColumns: DataTableColumnDef<ResponseTicketItemDTO>[] = [
    { id: "ticket", header: "Tiket", enableHiding: false, cell: ({ row }) => <TicketRowLink row={row.original} /> },
    { id: "status", header: "Status", cell: ({ row }) => <RequesterStatusCell status={row.original.status} /> },
    { id: "type", header: "Jenis", meta: { label: "Jenis", popIn: true },
        accessorFn: (row) => TICKET_TYPE_LABELS[row.type] },
    { id: "priority", header: "Prioritas", meta: { label: "Prioritas", popIn: true },
        accessorFn: (row) => row.priority ? TICKET_PRIORITY_LABELS[row.priority] : "Belum ditetapkan" },
    { id: "target", header: "Target", meta: { date: true }, cell: ({ row }) => <span className="flex flex-wrap items-center justify-end gap-2 whitespace-normal">
        {row.original.target_at ? formatWaitMoment(row.original.target_at) : "–"}
        <TargetMarkPill mark={row.original.target_mark} />
    </span> },
    { id: "updated", header: "Diperbarui", meta: { label: "Diperbarui", popIn: true, date: true },
        accessorFn: (row) => ParseDate(row.updated_at) },
];

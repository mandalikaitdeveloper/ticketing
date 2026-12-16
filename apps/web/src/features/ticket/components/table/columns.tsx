import { Link } from "@tanstack/react-router";
import type { ResponseTicketItemDTO } from "@ticketing/shared/ticket/ticket.schema";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { ParseDate } from "@/lib/utils";
import { TICKET_PRIORITY_LABELS, TICKET_TYPE_LABELS, ticketNumber } from "../../ticket.labels";
import { TicketStatusPill } from "../status-pill";

export function TicketRowLink({ row }: { row: Pick<ResponseTicketItemDTO, "number" | "title"> }) {
    return (
        <Link to="/ticket/$number" params={{ number: String(row.number) }}
            className="block min-w-0 whitespace-normal break-words text-sm font-semibold text-primary hover:underline">
            {ticketNumber(row.number)}
            <span className="block font-normal text-foreground">{row.title}</span>
        </Link>
    );
}

export const ticketColumns: DataTableColumnDef<ResponseTicketItemDTO>[] = [
    { id: "ticket", header: "Tiket", enableHiding: false, cell: ({ row }) => <TicketRowLink row={row.original} /> },
    { id: "status", header: "Status", cell: ({ row }) => <TicketStatusPill status={row.original.status} /> },
    { id: "type", header: "Jenis", cell: ({ row }) => TICKET_TYPE_LABELS[row.original.type] },
    { id: "priority", header: "Prioritas", cell: ({ row }) => row.original.priority
        ? TICKET_PRIORITY_LABELS[row.original.priority] : "Belum ditetapkan" },
    { id: "target", header: "Target", cell: ({ row }) => row.original.target_at ? ParseDate(row.original.target_at) : "–" },
    { id: "updated", header: "Diperbarui", cell: ({ row }) => ParseDate(row.original.updated_at) },
];

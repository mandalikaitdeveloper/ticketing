import { useMemo, useRef } from "react";
import { Ellipsis } from "lucide-react";
import type { QueryTicketWorklistDTO, ResponseTicketWorklistDTO, ResponseTicketWorklistItemDTO } from "@ticketing/shared/ticket/work/work.schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTooltipFocusReturn } from "@/components/ui/use-tooltip-focus-return";
import { DataTable } from "@/components/ui/table/data";
import { DataTablePagination } from "@/components/ui/table/data-table-pagination";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { usePermissions } from "@/features/auth/use.permissions";
import { ParseDate } from "@/lib/utils";
import { TargetMarkPill } from "../../../components/target-mark-pill";
import { TicketStatusPill } from "../../../components/status-pill";
import { TicketRowLink } from "../../../components/table/columns";
import { TICKET_PRIORITY_LABELS, ticketNumber } from "../../../ticket.labels";
import { workMenuEntries, type WorkAction } from "../../work-actions";
import { WorkMenuItems } from "../work-menu-items";

type Row = ResponseTicketWorklistItemDTO;
export type WorklistOpenAction = (action: WorkAction, row: Row, trigger: HTMLButtonElement | null) => void;
// CDP on 2026-12-25 measured a 656 px full-mode minimum with 12 px text and long rows.
const ACTIVE_WORKLIST_POP_IN_THRESHOLD = 708;
// CDP on 2026-12-25 measured a 772 px full-mode minimum for Perlu Ditutup with 12 px text and long rows.
const UPDATED_WORKLIST_POP_IN_THRESHOLD = 824;
const pageLengths = [10, 20, 50, 100];

function RowActions({ row, onAction }: { row: Row; onAction: WorklistOpenAction }) {
    const trigger = useRef<HTMLButtonElement>(null);
    const routedToDialog = useRef(false);
    const tip = useTooltipFocusReturn();
    const { has } = usePermissions();
    // A helper works through replies only: the row has no work action, whatever the answer lists (AC100, AB22).
    const entries = row.role === "helper" ? [] : workMenuEntries(row, has);
    if (!entries.length) return null;

    return (
        <DropdownMenu>
            <Tooltip {...tip.tooltipProps}>
                <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                        <Button ref={trigger} type="button" aria-label={`Pilih aksi ${ticketNumber(row.number)}`} variant="ghost" size="icon" {...tip.triggerProps}>
                            <Ellipsis aria-hidden="true" />
                        </Button>
                    </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>{`Pilih aksi ${ticketNumber(row.number)}`}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" onCloseAutoFocus={(event) => {
                tip.markFocusReturn();
                if (routedToDialog.current) event.preventDefault();
                routedToDialog.current = false;
            }}>
                <WorkMenuItems entries={entries} onSelect={(action) => {
                    routedToDialog.current = true;
                    onAction(action, row, trigger.current);
                }} />
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

const departmentLabel = (row: Row) => row.department?.display_name ?? row.department?.slug ?? "Tanpa departemen";

/** The ticket link, and the badge "Pendamping" when the person helps and is not the PIC (AC100). */
function TicketCell({ row }: { row: Row }) {
    return (
        <div className="flex min-w-0 flex-wrap items-start gap-2">
            <TicketRowLink row={row} />
            {row.role === "helper" && <Badge variant="secondary">Pendamping</Badge>}
        </div>
    );
}

function TargetCell({ row }: { row: Row }) {
    return (
        <div className="flex flex-wrap items-center justify-end gap-2 whitespace-normal">
            <span>{ParseDate(row.target_at)}</span>
            <TargetMarkPill mark={row.target_mark} />
        </div>
    );
}

// Only "Perlu Ditutup" and "Riwayat" sort by the latest change, so only they show the column (ui.md → Row: Diperbarui).
const updatedColumn: DataTableColumnDef<Row> = {
    id: "updated", header: "Diperbarui", meta: { label: "Diperbarui", popIn: true, date: true },
    accessorFn: (row) => ParseDate(row.updated_at),
};

export function WorklistRows({ data, tab, onAction, onPageChange, onPageSizeChange }: {
    data: ResponseTicketWorklistDTO;
    tab: QueryTicketWorklistDTO["tab"];
    onAction: WorklistOpenAction;
    onPageChange: (page: number) => void;
    onPageSizeChange: (take: number) => void;
}) {
    const columns = useMemo<DataTableColumnDef<Row>[]>(() => [
        { id: "ticket", header: "Tiket", enableHiding: false, cell: ({ row }) => <TicketCell row={row.original} /> },
        { id: "requester", header: "Pemohon", meta: { label: "Pemohon", popIn: true },
            accessorFn: (row) => row.requester.name, cell: ({ row }) => <span className="wrap-anywhere whitespace-normal">
                {row.original.requester.name}{" "}
                <span className="block text-xs text-muted-foreground [dl_&]:inline [dl_&]:[font-size:inherit] [dl_&]:before:content-['('] [dl_&]:after:content-[')']">
                    {departmentLabel(row.original)}
                </span>
            </span> },
        { id: "status", header: "Status", cell: ({ row }) => <TicketStatusPill status={row.original.status} /> },
        { id: "priority", header: "Prioritas", meta: { label: "Prioritas", popIn: true },
            accessorFn: (row) => TICKET_PRIORITY_LABELS[row.priority] },
        { id: "target", header: "Target", meta: { date: true }, cell: ({ row }) => <TargetCell row={row.original} /> },
        ...(tab === "active" ? [] : [updatedColumn]),
        { id: "actions", header: "Aksi", enableHiding: false, cell: ({ row }) => <RowActions row={row.original} onAction={onAction} /> },
    ], [tab, onAction]);

    return (
        <>
            <div className="hidden lg:block">
                <DataTable key={tab} popInThreshold={tab === "active" ? ACTIVE_WORKLIST_POP_IN_THRESHOLD : UPDATED_WORKLIST_POP_IN_THRESHOLD}
                    data={data.items} columns={columns} getRowId={(row) => String(row.number)}
                    page={data.page} pageSize={data.take} total={data.total} pageLength={pageLengths}
                    onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} virtualize={false}
                    enableReorder={false} persistState={false} renderToolbar={() => null} />
            </div>
            <div className="space-y-2 lg:hidden">
                <ul className="divide-y rounded-md border bg-card">
                    {data.items.map((row) => (
                        <li key={row.number} className="space-y-2 p-3">
                            <div className="flex items-start justify-between gap-2">
                                <TicketCell row={row} />
                                <RowActions row={row} onAction={onAction} />
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <TicketStatusPill status={row.status} />
                                <TargetMarkPill mark={row.target_mark} />
                            </div>
                            <p className="text-sm">{row.requester.name} · {departmentLabel(row)}</p>
                            <p className="text-xs text-muted-foreground">{TICKET_PRIORITY_LABELS[row.priority]} · Target {ParseDate(row.target_at)}</p>
                        </li>
                    ))}
                </ul>
                <DataTablePagination page={data.page} take={data.take} total={data.total} pageLength={pageLengths}
                    onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />
            </div>
        </>
    );
}

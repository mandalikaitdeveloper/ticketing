import { Fragment, useMemo, useRef } from "react";
import { Ellipsis } from "lucide-react";
import type { QueryTicketAssignmentDTO, ResponseTicketAssignmentItemDTO, ResponseTicketAssignmentListDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTooltipFocusReturn } from "@/components/ui/use-tooltip-focus-return";
import { DataTable } from "@/components/ui/table/data";
import { DataTablePagination } from "@/components/ui/table/data-table-pagination";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { usePermissions } from "@/features/auth/use.permissions";
import { ParseDate } from "@/lib/utils";
import { PERMISSIONS } from "@/shared/permissions";
import { assigneeWithHelpers, TICKET_PRIORITY_LABELS, TICKET_TYPE_LABELS, ticketNumber } from "../../ticket.labels";
import { WorkMenuItems } from "../../work/components/work-menu-items";
import { workMenuEntries, type WorkAction } from "../../work/work-actions";
import { TicketStatusPill } from "../status-pill";
import { TicketRowLink } from "../table/columns";
import { TargetMarkPill } from "../target-mark-pill";

export type QueueAction = "assign" | "reassign" | "reject" | Exclude<WorkAction, "start">;
type Row = ResponseTicketAssignmentItemDTO;
type OpenAction = (action: QueueAction, row: Row, trigger: HTMLButtonElement | null) => void;
const pageLengths = [10, 20, 50, 100];
const actions = [
    { action: "assign", label: "Tugaskan", perm: PERMISSIONS.ticketing.ticketAssign },
    { action: "reassign", label: "Alihkan", perm: PERMISSIONS.ticketing.ticketAssign },
    { action: "reject", label: "Tolak Tiket", perm: PERMISSIONS.ticketing.ticketReject },
] as const;

function RowActions({ row, onAction }: { row: Row; onAction: OpenAction }) {
    const trigger = useRef<HTMLButtonElement>(null);
    const routedToDialog = useRef(false);
    const tip = useTooltipFocusReturn();
    const { has } = usePermissions();
    const allowed = actions.filter(({ action, perm }) => row.allowed_actions.includes(action) && has(perm));
    // The queue adds the two closes after the S5 actions. "Mulai Proses" belongs to the worker, not to this queue (D4).
    const closes = workMenuEntries(row, has).filter((entry) => entry.action !== "start");
    if (!allowed.length && !closes.length) return null;

    return (
        <>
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
                    {allowed.map(({ action, label }, index) => (
                        <Fragment key={action}>
                            {action === "reject" && index > 0 && <DropdownMenuSeparator />}
                            <DropdownMenuItem variant={action === "reject" ? "destructive" : "default"}
                                onSelect={() => {
                                    routedToDialog.current = true;
                                    onAction(action, row, trigger.current);
                                }}>{label}</DropdownMenuItem>
                        </Fragment>
                    ))}
                    {allowed.length > 0 && closes.length > 0 && <DropdownMenuSeparator />}
                    <WorkMenuItems entries={closes} onSelect={(action) => {
                        routedToDialog.current = true;
                        if (action !== "start") onAction(action, row, trigger.current);
                    }} />
                </DropdownMenuContent>
            </DropdownMenu>
        </>
    );
}

function departmentLabel(row: Row) {
    return row.department?.display_name ?? row.department?.slug ?? "Tanpa departemen";
}

const baseColumns: DataTableColumnDef<Row>[] = [
    { id: "ticket", header: "Tiket", enableHiding: false, cell: ({ row }) => <TicketRowLink row={row.original} /> },
    { id: "requester", header: "Pemohon", cell: ({ row }) => <div className="whitespace-normal">
        {row.original.requester.name}
        <p className="text-xs text-muted-foreground">{departmentLabel(row.original)}</p>
    </div> },
    { id: "status", header: "Status", cell: ({ row }) => <TicketStatusPill status={row.original.status} /> },
    { id: "type", header: "Jenis", cell: ({ row }) => TICKET_TYPE_LABELS[row.original.type] },
];
const unassignedColumns: DataTableColumnDef<Row>[] = [
    { id: "created", header: "Dibuat", cell: ({ row }) => ParseDate(row.original.created_at) },
];
const assignedColumns: DataTableColumnDef<Row>[] = [
    { id: "priority", header: "Prioritas", cell: ({ row }) => row.original.priority ? TICKET_PRIORITY_LABELS[row.original.priority] : "–" },
    { id: "assignee", header: "Staf IT", cell: ({ row }) => assigneeWithHelpers(row.original.assignee, row.original.helpers) },
    { id: "target", header: "Target", cell: ({ row }) => <span className="flex flex-wrap items-center gap-2 whitespace-normal">
        {row.original.target_at ? ParseDate(row.original.target_at) : "–"}
        <TargetMarkPill mark={row.original.target_mark} />
    </span> },
    { id: "updated", header: "Diperbarui", cell: ({ row }) => ParseDate(row.original.updated_at) },
];

export function QueueRows({ data, view, onAction, onPageChange, onPageSizeChange }: {
    data: ResponseTicketAssignmentListDTO;
    view: QueryTicketAssignmentDTO["view"];
    onAction: OpenAction;
    onPageChange: (page: number) => void;
    onPageSizeChange: (take: number) => void;
}) {
    const assigned = view === "assigned";
    const columns = useMemo<DataTableColumnDef<Row>[]>(() => [
        ...baseColumns, ...(assigned ? assignedColumns : unassignedColumns),
        { id: "actions", header: "Aksi", enableHiding: false, cell: ({ row }) => <RowActions row={row.original} onAction={onAction} /> },
    ], [assigned, onAction]);

    return (
        <>
            <div className="hidden lg:block">
                <DataTable key={view} data={data.items} columns={columns} getRowId={(row) => String(row.number)}
                    page={data.page} pageSize={data.take} total={data.total} pageLength={pageLengths}
                    onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} virtualize={false}
                    enableReorder={false} persistState={false} renderToolbar={() => null} />
            </div>
            <div className="space-y-2 lg:hidden">
                <ul className="divide-y rounded-md border bg-card">
                    {data.items.map((row) => (
                        <li key={row.number} className="space-y-2 p-3">
                            <div className="flex items-start justify-between gap-2">
                                <TicketRowLink row={row} />
                                <RowActions row={row} onAction={onAction} />
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <TicketStatusPill status={row.status} />
                                <span className="text-xs text-muted-foreground">{TICKET_TYPE_LABELS[row.type]}</span>
                            </div>
                            <p className="text-sm">{row.requester.name} · {departmentLabel(row)}</p>
                            {assigned && <p className="text-xs text-muted-foreground">
                                {assigneeWithHelpers(row.assignee, row.helpers)} · {row.priority ? TICKET_PRIORITY_LABELS[row.priority] : "–"}
                                {row.target_at && ` · Target ${ParseDate(row.target_at)}`}
                            </p>}
                            {assigned && <TargetMarkPill mark={row.target_mark} />}
                            <p className="text-xs text-muted-foreground">
                                {assigned ? `Diperbarui ${ParseDate(row.updated_at)}` : `Dibuat ${ParseDate(row.created_at)}`}
                            </p>
                        </li>
                    ))}
                </ul>
                <DataTablePagination page={data.page} take={data.take} total={data.total} pageLength={pageLengths}
                    onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />
            </div>
        </>
    );
}

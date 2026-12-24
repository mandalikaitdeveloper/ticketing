import { useMemo, useRef } from "react";
import { Ellipsis, Pencil, UserRoundPlus } from "lucide-react";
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
import { assignmentAction } from "../assignment/assignment-action";
import { TicketStatusPill } from "../status-pill";
import { TicketRowLink } from "../table/columns";
import { TargetMarkPill } from "../target-mark-pill";

export type QueueAction = "assign" | "reassign" | "change_priority" | "reject" | Exclude<WorkAction, "start">;
type Row = ResponseTicketAssignmentItemDTO;
type OpenAction = (action: QueueAction, row: Row, trigger: HTMLButtonElement | null) => void;
const queuePins = { start: [], end: ["actions"] };
// CDP on 2026-12-25 measured a 702 px unassigned full-mode minimum with 12 px text and long rows.
const UNASSIGNED_POP_IN_THRESHOLD = 835;
// CDP on 2026-12-25 measured a 946 px assigned full-mode minimum with 12 px text and long rows.
const ASSIGNED_POP_IN_THRESHOLD = 1100;
const pageLengths = [10, 20, 50, 100];

function RowActions({ row, onAction }: { row: Row; onAction: OpenAction }) {
    const trigger = useRef<HTMLButtonElement>(null);
    const routedToDialog = useRef(false);
    const tip = useTooltipFocusReturn();
    const { has } = usePermissions();
    const direct = assignmentAction(row.allowed_actions, has);
    const canReject = row.allowed_actions.includes("reject") && has(PERMISSIONS.ticketing.ticketReject);
    // The queue adds the two closes after the S5 actions. "Mulai Proses" belongs to the worker, not to this queue (D4).
    const closes = workMenuEntries(row, has).filter((entry) => entry.action !== "start");
    const showMenu = canReject || closes.length > 0;
    if (!direct && !showMenu) return null;

    return (
        <div className="flex items-center gap-1 relative z-10 max-lg:ml-auto max-lg:gap-2">
            {direct && <Button type="button" size="sm" variant="outline" className="text-primary max-lg:h-11"
                data-queue-trigger={`${direct.kind}-${row.number}`} aria-label={`${direct.label} ${ticketNumber(row.number)}`}
                onClick={(event) => onAction(direct.kind, row, event.currentTarget)}>
                {direct.kind === "change_priority" ? <Pencil aria-hidden="true" /> : <UserRoundPlus aria-hidden="true" />}
                {direct.label}
            </Button>}
            {showMenu && <DropdownMenu>
                <Tooltip {...tip.tooltipProps}>
                    <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                            <Button ref={trigger} type="button" data-queue-trigger={`menu-${row.number}`}
                                aria-label={`Pilih aksi ${ticketNumber(row.number)}`} variant="ghost" size="icon" className="max-lg:size-11" {...tip.triggerProps}>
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
                    <WorkMenuItems entries={closes} onSelect={(action) => {
                        routedToDialog.current = true;
                        if (action !== "start") onAction(action, row, trigger.current);
                    }} />
                    {canReject && closes.length > 0 && <DropdownMenuSeparator />}
                    {canReject && <DropdownMenuItem variant="destructive" onSelect={() => {
                        routedToDialog.current = true;
                        onAction("reject", row, trigger.current);
                    }}>Tolak Tiket</DropdownMenuItem>}
                </DropdownMenuContent>
            </DropdownMenu>}
        </div>
    );
}

function departmentLabel(row: Row) {
    return row.department?.display_name ?? row.department?.slug ?? "Tanpa departemen";
}

const baseColumns: DataTableColumnDef<Row>[] = [
    { id: "ticket", header: "Tiket", enableHiding: false, cell: ({ row }) => <div className="min-w-24 wrap-anywhere"><TicketRowLink row={row.original} /></div> },
    { id: "requester", accessorFn: (row) => row.requester.name, header: "Pemohon", meta: { popIn: true },
        cell: ({ row }) => <span className="wrap-anywhere whitespace-normal">
            {row.original.requester.name}{" "}
            <span className="block text-xs text-muted-foreground [dl_&]:inline [dl_&]:[font-size:inherit] [dl_&]:before:content-['('] [dl_&]:after:content-[')']">
                {departmentLabel(row.original)}
            </span>
        </span> },
    { id: "status", header: "Status", meta: {
        getCellClassName: () => "[&_[data-slot=badge]]:whitespace-normal",
    }, cell: ({ row }) => <TicketStatusPill status={row.original.status} /> },
    { id: "type", accessorKey: "type", header: "Jenis", meta: { popIn: true },
        cell: ({ row }) => <span className="whitespace-normal">{TICKET_TYPE_LABELS[row.original.type]}</span> },
];
const dateColumnMeta = {
    date: true,
    getCellClassName: () => "whitespace-normal",
} as const;

function QueueDate({ value }: { value: Date | string }) {
    const dateTime = ParseDate(value);
    const timeSeparator = dateTime.lastIndexOf(" ");
    return <><span className="whitespace-nowrap">{dateTime.slice(0, timeSeparator)}</span>{dateTime.slice(timeSeparator)}</>;
}

const unassignedColumns: DataTableColumnDef<Row>[] = [
    { id: "created", header: "Dibuat", meta: dateColumnMeta, cell: ({ row }) => <QueueDate value={row.original.created_at} /> },
];
const assignedColumns: DataTableColumnDef<Row>[] = [
    { id: "priority", accessorKey: "priority", header: "Prioritas", meta: { popIn: true },
        cell: ({ row }) => row.original.priority ? TICKET_PRIORITY_LABELS[row.original.priority] : "–" },
    { id: "assignee", header: "Staf IT", cell: ({ row }) => <span className="wrap-anywhere whitespace-normal">{assigneeWithHelpers(row.original.assignee, row.original.helpers)}</span> },
    { id: "target", header: "Target", meta: dateColumnMeta, cell: ({ row }) => <span className="flex flex-wrap items-center justify-end gap-2 whitespace-normal">
        <span>{row.original.target_at ? <QueueDate value={row.original.target_at} /> : "–"}</span>
        <TargetMarkPill mark={row.original.target_mark} />
    </span> },
    { id: "updated", accessorKey: "updated_at", header: "Diperbarui", meta: { ...dateColumnMeta, popIn: true },
        cell: ({ row }) => <span className="whitespace-normal tabular-nums"><QueueDate value={row.original.updated_at} /></span> },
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
            <div className={assigned ? "hidden lg:block [&_td]:px-2 [&_th]:px-2" : "hidden lg:block"}>
                <DataTable key={view} data={data.items} columns={columns} getRowId={(row) => String(row.number)}
                    page={data.page} pageSize={data.take} total={data.total} pageLength={pageLengths}
                    onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} virtualize={false}
                    showPinControls={false} popInThreshold={assigned ? ASSIGNED_POP_IN_THRESHOLD : UNASSIGNED_POP_IN_THRESHOLD}
                    defaultPinning={queuePins} enableReorder={false} persistState={false} renderToolbar={() => null} />
            </div>
            <div className="space-y-2 lg:hidden">
                <ul className="divide-y rounded-md border bg-card">
                    {data.items.map((row) => (
                        <li key={row.number} className="relative space-y-3 p-4 wrap-anywhere">
                            <div className="flex items-start justify-between gap-3">
                                <TicketRowLink row={row} stretch />
                                <TicketStatusPill status={row.status} />
                            </div>
                            <div className="space-y-1">
                                <p className="text-sm">{row.requester.name} · {departmentLabel(row)}</p>
                                <p className="text-xs text-muted-foreground">{TICKET_TYPE_LABELS[row.type]}</p>
                            </div>
                            {assigned && <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                                <dt className="text-muted-foreground">Staf IT</dt>
                                <dd>{assigneeWithHelpers(row.assignee, row.helpers)}</dd>
                                <dt className="text-muted-foreground">Prioritas</dt>
                                <dd>{row.priority ? TICKET_PRIORITY_LABELS[row.priority] : "–"}</dd>
                                <dt className="text-muted-foreground">Target</dt>
                                <dd className="flex flex-wrap items-center gap-2">
                                    {row.target_at ? ParseDate(row.target_at) : "–"}
                                    <TargetMarkPill mark={row.target_mark} />
                                </dd>
                            </dl>}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="flex min-w-24 flex-1 flex-wrap gap-x-1 text-xs text-muted-foreground">
                                    <span>{assigned ? "Diperbarui" : "Dibuat"}</span>
                                    <span>{ParseDate(assigned ? row.updated_at : row.created_at)}</span>
                                </p>
                                <RowActions row={row} onAction={onAction} />
                            </div>
                        </li>
                    ))}
                </ul>
                <DataTablePagination page={data.page} take={data.take} total={data.total} pageLength={pageLengths}
                    onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />
            </div>
        </>
    );
}

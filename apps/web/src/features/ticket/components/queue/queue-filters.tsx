import { useRef, type ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { TICKET_PRIORITY, TICKET_STATUS, TICKET_TYPE } from "@ticketing/shared/enums";
import type { QueryTicketAssignmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { personLabels } from "@/lib/person-label";
import { formatNumber } from "@/lib/utils";
import { TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS, TICKET_TYPE_LABELS } from "../../ticket.labels";
import { useTicketStaffOptions } from "../../use.ticket";
import { FilterSelect } from "../filter-select";

function activeFilters({ view, status, type, priority, assignee_id }: QueryTicketAssignmentDTO, staffLabel?: string) {
    const filters = [];
    if (status && (view === "assigned" || status !== "new")) filters.push({ key: "status", label: TICKET_STATUS_LABELS[status] });
    if (assignee_id) filters.push({ key: "staff", label: staffLabel ?? "Staf IT tidak tersedia" });
    if (type) filters.push({ key: "type", label: TICKET_TYPE_LABELS[type] });
    if (priority) filters.push({ key: "priority", label: TICKET_PRIORITY_LABELS[priority] });
    return filters;
}

export const queueHasFilters = (query: QueryTicketAssignmentDTO) => Boolean(query.search || activeFilters(query).length);

const unassignedStatuses = ["new", "rejected", "cancelled"] as const;

function compactField(label: string, control: ReactNode) {
    return (
        <fieldset className="min-w-0 space-y-2">
            <legend className="text-xs font-semibold text-muted-foreground">{label}</legend>
            {control}
        </fieldset>
    );
}

export function QueueFilters({ query, search, setSearch, update, reset, total }: {
    query: QueryTicketAssignmentDTO;
    search: string;
    setSearch: (text: string) => void;
    update: (next: Partial<QueryTicketAssignmentDTO>) => void;
    reset: () => void;
    total?: number;
}) {
    const assigned = query.view === "assigned";
    const { staff, canListStaff } = useTicketStaffOptions(assigned);
    const searchInput = useRef<HTMLInputElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const people = staff.data?.items ?? [];
    const staffLabels = personLabels(people);
    const staffLabel = canListStaff && query.assignee_id ? staffLabels.get(query.assignee_id) : undefined;
    const unlistedAssignee = query.assignee_id && (!canListStaff || (!staff.isPending && !staffLabel));
    const filters = activeFilters(query, canListStaff && staff.isPending ? "Memuat staf IT..." : staffLabel);
    const count = filters.length;
    const resetButton = (count > 0 || search.trim() !== "") && <Button type="button" variant="ghost" onClick={reset}>Atur Ulang</Button>;
    const staffError = assigned && canListStaff && staff.isError && <div className="flex items-center gap-2 text-sm">
        <p role="alert">Staf IT tidak dapat dimuat.</p>
        <Button type="button" variant="link" size="sm" disabled={staff.isFetching} onClick={() => void staff.refetch()}>Coba Lagi</Button>
    </div>;
    const staffField = (prefix: boolean) => assigned && (canListStaff || unlistedAssignee) && <>
        {unlistedAssignee ? (
            <Button type="button" variant="outline" className="max-lg:h-11" onClick={() => update({ assignee_id: undefined })}>
                Hapus filter staf IT <X aria-hidden="true" />
            </Button>
        ) : (
            <FilterSelect label="Staf IT" allLabel={staff.isPending ? "Memuat staf IT..." : "Semua staf IT"} prefix={prefix} value={query.assignee_id}
                options={people.map((person) => person.id)} labels={Object.fromEntries(staffLabels)}
                disabled={staff.isPending || staff.isError} onChange={(assignee_id) => update({ assignee_id })} />
        )}
        {staffError}
    </>;

    const statusField = (prefix: boolean) => <FilterSelect label="Status" allLabel="Semua status" prefix={prefix} value={query.status ?? (assigned ? undefined : "new")}
        options={assigned ? TICKET_STATUS : unassignedStatuses} labels={TICKET_STATUS_LABELS} all={assigned}
        onChange={(status) => update({ status: !assigned && status === "new" ? undefined : status })} />;
    const typeField = (prefix: boolean) => <FilterSelect label="Jenis permintaan" allLabel="Semua jenis permintaan" prefix={prefix} value={query.type} options={TICKET_TYPE}
        labels={TICKET_TYPE_LABELS} onChange={(type) => update({ type })} />;
    const priorityField = (prefix: boolean) => assigned && <FilterSelect label="Prioritas" allLabel="Semua prioritas" prefix={prefix} value={query.priority} options={TICKET_PRIORITY}
        labels={TICKET_PRIORITY_LABELS} onChange={(priority) => update({ priority })} />;

    return (
        <div className="flex flex-wrap items-center gap-2 lg:rounded-md lg:border lg:bg-muted/50 lg:p-4">
            <InputGroup className="flex-1 bg-card max-lg:h-11 lg:min-w-48 lg:max-w-xs">
                <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
                <InputGroupInput ref={searchInput} aria-label="Cari tiket" placeholder="Cari tiket" value={search}
                    maxLength={100} onChange={(event) => setSearch(event.target.value)} />
            </InputGroup>
            <div className="hidden lg:contents">{statusField(true)}{typeField(true)}{priorityField(true)}{staffField(true)}{resetButton}</div>
            <Dialog>
                <DialogTrigger asChild>
                    <Button ref={trigger} type="button" variant="outline" className="h-11 bg-card px-3 lg:hidden">
                        <SlidersHorizontal aria-hidden="true" />Filter{count > 0 && ` (${count})`}
                    </Button>
                </DialogTrigger>
                <DialogContent fullScreenBelowSm className="sm:max-w-lg"
                    onCloseAutoFocus={(event) => {
                        if (!trigger.current?.getClientRects().length) {
                            event.preventDefault();
                            searchInput.current?.focus();
                        }
                    }}>
                    <DialogHeader className="text-left">
                        <DialogTitle>Filter tiket</DialogTitle>
                        <DialogDescription>{assigned ? "Sudah Ditugaskan" : "Belum Ditugaskan"}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 [&_[data-slot=select-trigger]]:min-h-11 [&_[data-slot=select-trigger]]:w-full [&_[data-slot=select-trigger]]:max-w-full">
                        {compactField("Status", statusField(false))}
                        {assigned && (canListStaff || unlistedAssignee) && compactField("Staf IT", staffField(false))}
                        {compactField("Jenis permintaan", typeField(false))}
                        {assigned && compactField("Prioritas", priorityField(false))}
                    </div>
                    <DialogFooter className="flex-row justify-end max-sm:px-3 max-sm:[&_button]:min-h-11 max-sm:[&_button]:px-3">
                        {resetButton}
                        <DialogClose asChild>
                            <Button type="button">{total === undefined ? "Lihat tiket" : `Lihat ${formatNumber(total)} tiket`}</Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {count > 0 && (
                <ul aria-label="Filter aktif" className="flex w-full flex-wrap gap-2 lg:hidden">
                    {filters.map(({ key, label }) => (
                        <Badge key={key} asChild variant="secondary" className="max-w-full py-1 whitespace-normal wrap-anywhere">
                            <li>{label}</li>
                        </Badge>
                    ))}
                </ul>
            )}
        </div>
    );
}

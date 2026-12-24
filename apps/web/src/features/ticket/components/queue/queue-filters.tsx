import { useEffect, useRef, useState, type ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { TICKET_PRIORITY, TICKET_STATUS, TICKET_TYPE } from "@ticketing/shared/enums";
import type { QueryTicketAssignmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { personLabels } from "@/lib/person-label";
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

type FilterChoices = Pick<QueryTicketAssignmentDTO, "status" | "type" | "priority" | "assignee_id">;
const defaultChoices: FilterChoices = { status: undefined, type: undefined, priority: undefined, assignee_id: undefined };
const desktopQuery = "(min-width: 64rem)";
const unassignedStatuses = ["new", "rejected", "cancelled"] as const;

function compactField(label: string, control: ReactNode) {
    return (
        <fieldset className="min-w-0 space-y-2">
            <legend className="text-xs font-semibold text-muted-foreground">{label}</legend>
            {control}
        </fieldset>
    );
}

export function QueueFilters({ query, search, setSearch, update, reset }: {
    query: QueryTicketAssignmentDTO;
    search: string;
    setSearch: (text: string) => void;
    update: (next: Partial<QueryTicketAssignmentDTO>) => void;
    reset: () => void;
}) {
    const assigned = query.view === "assigned";
    const { staff, canListStaff } = useTicketStaffOptions(assigned);
    const searchInput = useRef<HTMLInputElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const focusSearchOnClose = useRef(false);
    const [pending, setPending] = useState<FilterChoices | null>(null);
    const open = pending !== null;

    useEffect(() => {
        if (!open || typeof window.matchMedia !== "function") return;
        const media = window.matchMedia(desktopQuery);
        function closeOnDesktop() {
            if (media.matches) {
                focusSearchOnClose.current = true;
                setPending(null);
            }
        }
        media.addEventListener("change", closeOnDesktop);
        closeOnDesktop();
        return () => media.removeEventListener("change", closeOnDesktop);
    }, [open]);

    const people = staff.data?.items ?? [];
    const staffLabels = personLabels(people);
    const staffLabel = canListStaff && query.assignee_id ? staffLabels.get(query.assignee_id) : undefined;
    const filters = activeFilters(query, canListStaff && staff.isPending ? "Memuat staf IT..." : staffLabel);
    const count = filters.length;

    function renderFields(choices: FilterChoices, change: (next: FilterChoices) => void, compact = false) {
        const { status, type, priority, assignee_id } = choices;
        const unlistedAssignee = assignee_id && (!canListStaff || (!staff.isPending && !staffLabels.has(assignee_id)));
        const selectProps = compact ? { className: "min-h-11 w-full max-w-full sm:w-full" } : { prefix: true };
        const statusField = <FilterSelect label="Status" allLabel="Semua status" {...selectProps}
            value={status ?? (assigned ? undefined : "new")} options={assigned ? TICKET_STATUS : unassignedStatuses}
            labels={TICKET_STATUS_LABELS} all={assigned}
            onChange={(next) => change({ status: !assigned && next === "new" ? undefined : next })} />;
        const staffField = assigned && (canListStaff || unlistedAssignee) && <>
            {unlistedAssignee ? (
                <Button type="button" variant="outline" className={compact ? "min-h-11" : undefined}
                    onClick={() => change({ assignee_id: undefined })}>
                    Hapus filter staf IT <X aria-hidden="true" />
                </Button>
            ) : (
                <FilterSelect label="Staf IT" allLabel={staff.isPending ? "Memuat staf IT..." : "Semua staf IT"} {...selectProps}
                    value={assignee_id} options={people.map((person) => person.id)} labels={Object.fromEntries(staffLabels)}
                    disabled={staff.isPending || staff.isError} onChange={(id) => change({ assignee_id: id })} />
            )}
            {canListStaff && staff.isError && <div className="flex items-center gap-2 text-sm">
                <p role="alert">Staf IT tidak dapat dimuat.</p>
                <Button type="button" variant="link" size="sm" className={compact ? "min-h-11" : undefined}
                    disabled={staff.isFetching} onClick={() => void staff.refetch()}>Coba Lagi</Button>
            </div>}
        </>;
        const typeField = <FilterSelect label="Jenis permintaan" allLabel="Semua jenis permintaan" {...selectProps}
            value={type} options={TICKET_TYPE} labels={TICKET_TYPE_LABELS} onChange={(next) => change({ type: next })} />;
        const priorityField = assigned && <FilterSelect label="Prioritas" allLabel="Semua prioritas" {...selectProps}
            value={priority} options={TICKET_PRIORITY} labels={TICKET_PRIORITY_LABELS} onChange={(next) => change({ priority: next })} />;

        if (!compact) return <>{statusField}{typeField}{priorityField}{staffField}</>;
        return <>
            {compactField("Status", statusField)}
            {staffField && compactField("Staf IT", staffField)}
            {compactField("Jenis permintaan", typeField)}
            {priorityField && compactField("Prioritas", priorityField)}
        </>;
    }

    return (
        <div className="flex flex-wrap items-center gap-2 lg:rounded-md lg:border lg:bg-muted/50 lg:p-4">
            <InputGroup className="flex-1 bg-card max-lg:h-11 lg:min-w-48 lg:max-w-xs">
                <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
                <InputGroupInput ref={searchInput} aria-label="Cari tiket" placeholder="Cari tiket" value={search}
                    className="max-lg:h-11 max-lg:text-base" maxLength={100} onChange={(event) => setSearch(event.target.value)} />
            </InputGroup>
            <div className="hidden lg:contents">
                {renderFields(query, update)}
                {(count > 0 || search.trim() !== "") && <Button type="button" variant="ghost" onClick={reset}>Atur Ulang</Button>}
            </div>
            <Sheet open={open} onOpenChange={(nextOpen) => {
                const { status, type, priority, assignee_id } = query;
                setPending(nextOpen ? { status, type, priority, assignee_id } : null);
            }}>
                <SheetTrigger asChild>
                    <Button ref={trigger} type="button" variant="outline" className="h-11 bg-card px-3 lg:hidden">
                        <SlidersHorizontal aria-hidden="true" />Filter{count > 0 && ` (${count})`}
                    </Button>
                </SheetTrigger>
                <SheetContent side="bottom" className="max-h-[90dvh] gap-0 overflow-hidden"
                    onCloseAutoFocus={(event) => {
                        if (focusSearchOnClose.current || !trigger.current?.getClientRects().length) {
                            event.preventDefault();
                            focusSearchOnClose.current = false;
                            searchInput.current?.focus();
                        }
                    }}>
                    <SheetHeader className="shrink-0 pr-14 text-left">
                        <SheetTitle>Filter tiket</SheetTitle>
                        <SheetDescription>{assigned ? "Sudah Ditugaskan" : "Belum Ditugaskan"}</SheetDescription>
                    </SheetHeader>
                    {pending && <>
                        <div className="min-h-0 space-y-4 overflow-y-auto px-4 py-1">
                            {renderFields(pending, (next) => setPending((current) => current && { ...current, ...next }), true)}
                        </div>
                        <SheetFooter className="shrink-0 flex-row justify-end">
                            {activeFilters({ ...query, ...pending }).length > 0 &&
                                <Button type="button" variant="ghost" className="min-h-11"
                                    onClick={() => setPending(defaultChoices)}>Atur Ulang</Button>}
                            <Button type="button" className="min-h-11" onClick={() => {
                                update(pending);
                                setPending(null);
                            }}>Terapkan</Button>
                        </SheetFooter>
                    </>}
                </SheetContent>
            </Sheet>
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

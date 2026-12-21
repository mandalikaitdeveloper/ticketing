import { Search, X } from "lucide-react";
import { TICKET_PRIORITY, TICKET_STATUS, TICKET_TYPE } from "@ticketing/shared/enums";
import type { QueryTicketAssignmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { personLabels } from "@/lib/person-label";
import { TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS, TICKET_TYPE_LABELS } from "../../ticket.labels";
import { useTicketStaffOptions } from "../../use.ticket";
import { FilterSelect } from "../filter-select";

export const queueHasFilters = ({ view, search, status, type, priority, assignee_id }: QueryTicketAssignmentDTO) =>
    Boolean(search || type || priority || assignee_id || (status && (view === "assigned" || status !== "new")));

const unassignedStatuses = ["new", "rejected", "cancelled"] as const;

export function QueueFilters({ query, search, setSearch, update, reset }: {
    query: QueryTicketAssignmentDTO;
    search: string;
    setSearch: (text: string) => void;
    update: (next: Partial<QueryTicketAssignmentDTO>) => void;
    reset: () => void;
}) {
    const assigned = query.view === "assigned";
    const { staff, canListStaff } = useTicketStaffOptions(assigned);
    const people = staff.data?.items ?? [];
    const staffLabels = personLabels(people);
    const unlistedAssignee = query.assignee_id && (!canListStaff || (!staff.isPending && !staffLabels.has(query.assignee_id)));

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <InputGroup className="w-full bg-card sm:max-w-xs">
                    <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
                    <InputGroupInput aria-label="Cari tiket" placeholder="Cari tiket" value={search}
                        maxLength={100} onChange={(event) => setSearch(event.target.value)} />
                </InputGroup>
                <FilterSelect label={assigned ? "Semua status" : "Status"} value={query.status ?? (assigned ? undefined : "new")}
                    options={assigned ? TICKET_STATUS : unassignedStatuses} labels={TICKET_STATUS_LABELS} all={assigned}
                    onChange={(status) => update({ status: !assigned && status === "new" ? undefined : status })} />
                <FilterSelect label="Semua jenis permintaan" value={query.type} options={TICKET_TYPE} labels={TICKET_TYPE_LABELS}
                    onChange={(type) => update({ type })} />
                {assigned && <>
                    <FilterSelect label="Semua prioritas" value={query.priority} options={TICKET_PRIORITY} labels={TICKET_PRIORITY_LABELS}
                        onChange={(priority) => update({ priority })} />
                    {canListStaff && !unlistedAssignee && <FilterSelect label={staff.isPending ? "Memuat staf IT..." : "Semua staf IT"} value={query.assignee_id}
                        options={people.map((person) => person.id)}
                        labels={Object.fromEntries(people.map((person) => [person.id, staffLabels.get(person.id) ?? person.name]))}
                        disabled={staff.isPending || staff.isError} onChange={(assignee_id) => update({ assignee_id })} />}
                    {unlistedAssignee && (
                        <Button type="button" variant="outline" onClick={() => update({ assignee_id: undefined })}>
                            Hapus filter staf IT <X aria-hidden="true" />
                        </Button>
                    )}
                </>}
                {(queueHasFilters(query) || search.trim()) && <Button type="button" variant="ghost" onClick={reset}>Atur Ulang</Button>}
            </div>
            {assigned && canListStaff && staff.isError && <div className="flex items-center gap-2 text-sm">
                <p role="alert">Staf IT tidak dapat dimuat.</p>
                <Button type="button" variant="link" size="sm" disabled={staff.isFetching} onClick={() => void staff.refetch()}>Coba Lagi</Button>
            </div>}
        </div>
    );
}

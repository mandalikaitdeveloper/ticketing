import { Search } from "lucide-react";
import { TICKET_PRIORITY, type TicketStatusDTO } from "@ticketing/shared/enums";
import type { QueryTicketWorklistDTO } from "@ticketing/shared/ticket/work/work.schema";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { FilterSelect } from "../../../components/filter-select";
import { TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS } from "../../../ticket.labels";

/** The statuses each tab may filter by (BR1, BR2). "Perlu Ditutup" has one status, so it shows no status select. */
export const WORKLIST_TAB_STATUSES: Record<QueryTicketWorklistDTO["tab"], readonly TicketStatusDTO[]> = {
    active: ["new", "in_progress", "waiting_requester"],
    to_close: [],
    history: ["closed", "rejected", "cancelled"],
};

export const worklistHasFilters = ({ search, status, priority }: QueryTicketWorklistDTO) => Boolean(search || status || priority);

export function WorklistFilters({ query, search, setSearch, update, reset }: {
    query: QueryTicketWorklistDTO;
    search: string;
    setSearch: (text: string) => void;
    update: (next: Partial<QueryTicketWorklistDTO>) => void;
    reset: () => void;
}) {
    const statuses = WORKLIST_TAB_STATUSES[query.tab];
    return (
        <div className="flex flex-wrap items-center gap-2">
            <InputGroup className="w-full bg-card sm:max-w-xs">
                <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
                <InputGroupInput aria-label="Cari tiket" placeholder="Cari tiket" value={search}
                    maxLength={100} onChange={(event) => setSearch(event.target.value)} />
            </InputGroup>
            {statuses.length > 0 && <FilterSelect label="Status" allLabel="Semua status" prefix value={query.status} options={statuses}
                labels={TICKET_STATUS_LABELS} onChange={(status) => update({ status })} />}
            <FilterSelect label="Prioritas" allLabel="Semua prioritas" prefix value={query.priority} options={TICKET_PRIORITY}
                labels={TICKET_PRIORITY_LABELS} onChange={(priority) => update({ priority })} />
            {(worklistHasFilters(query) || search.trim()) && <Button type="button" variant="ghost" onClick={reset}>Atur Ulang</Button>}
        </div>
    );
}

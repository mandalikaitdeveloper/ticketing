import { CALENDAR_LABEL, type CalendarLabelDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { TICKET_TYPE, type TicketTypeDTO } from "@ticketing/shared/enums";
import { Button } from "@/components/ui/button";
import { SelectFilter } from "@/components/ui/form/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { TICKET_TYPE_LABELS } from "@/features/ticket/ticket.labels";
import { CALENDAR_LABEL_TEXT } from "../it-calendar.labels";
import type { CalendarFilterAccess, CalendarSearch } from "../it-calendar.schema";

type FilterPatch = Partial<Pick<CalendarSearch, "staff_id" | "label" | "type" | "mine">>;

interface CalendarFiltersProps {
    search: CalendarSearch;
    /** Which filters the keys allow (README BR14). The server still refuses a forbidden one. */
    access: CalendarFilterAccess;
    hasFilter: boolean;
    staff: readonly { id: string; name: string }[];
    onChange: (patch: FilterPatch) => void;
    onReset: () => void;
}

const LABEL_OPTIONS = CALENDAR_LABEL.map((value) => ({ value, label: CALENDAR_LABEL_TEXT[value] }));
// The ticket label map is the one source of the type labels (ticket BR37, rule FA03).
const TYPE_OPTIONS = TICKET_TYPE.map((value) => ({ value, label: TICKET_TYPE_LABELS[value] }));

// The filter row (DS-O02, DS-O03): a control that the keys do not allow is hidden, not disabled. Each change writes the URL.
export function CalendarFilters({ search, access, hasFilter, staff, onChange, onReset }: CalendarFiltersProps) {
    return (
        <div className="flex flex-wrap items-center gap-2">
            <SelectFilter
                className="w-full sm:w-48"
                aria-label="Staf IT"
                placeholder="Semua staf"
                canSearching
                value={search.staff_id}
                options={staff.map((person) => ({ value: person.id, label: person.name }))}
                onChange={(value) => onChange({ staff_id: String(value) })}
                onReset={() => onChange({ staff_id: undefined })}
            />
            <SelectFilter
                className="w-full sm:w-48"
                aria-label="Keterangan"
                placeholder="Semua keterangan"
                value={search.label}
                options={LABEL_OPTIONS}
                onChange={(value) => onChange({ label: value as CalendarLabelDTO })}
                onReset={() => onChange({ label: undefined })}
            />
            {access.type ? (
                <SelectFilter
                    className="w-full sm:w-52"
                    aria-label="Jenis Permintaan"
                    placeholder="Semua jenis"
                    value={search.type}
                    options={TYPE_OPTIONS}
                    onChange={(value) => onChange({ type: value as TicketTypeDTO })}
                    onReset={() => onChange({ type: undefined })}
                />
            ) : null}
            {access.mine ? (
                <div className="flex items-center gap-2">
                    <Switch id="calendar-mine" checked={search.mine === true} onCheckedChange={(checked) => onChange({ mine: checked ? true : undefined })} />
                    <Label htmlFor="calendar-mine" className="text-sm">
                        Tiket Saya
                    </Label>
                </div>
            ) : null}
            {hasFilter ? (
                <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={onReset}>
                    Atur Ulang
                </Button>
            ) : null}
        </div>
    );
}

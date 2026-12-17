import { queryOptions } from "@tanstack/react-query";
import type { QueryCalendarEntriesDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { calendarWindow } from "./it-calendar.dates";
import type { CalendarSearch } from "./it-calendar.schema";
import * as service from "./it-calendar.service";

export const IT_CALENDAR_KEY = "it-calendar";

const ENTRIES_STALE_MS = 60_000;
const IT_STAFF_STALE_MS = 5 * 60_000;

/** The request of one screen state: the window from `view` and `date`, plus the filters that are set. */
export function calendarEntriesParams(search: CalendarSearch): QueryCalendarEntriesDTO {
    const { view, date, ...filters } = search;
    const defined = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined));
    return { ...calendarWindow(view, date), ...defined };
}

export const calendarQueries = {
    entries: (params: QueryCalendarEntriesDTO) =>
        queryOptions({
            queryKey: [IT_CALENDAR_KEY, "entries", params],
            queryFn: () => service.entries(params),
            staleTime: ENTRIES_STALE_MS,
        }),
    itStaff: () =>
        queryOptions({
            queryKey: [IT_CALENDAR_KEY, "it-staff"],
            queryFn: () => service.itStaff(),
            staleTime: IT_STAFF_STALE_MS,
        }),
};

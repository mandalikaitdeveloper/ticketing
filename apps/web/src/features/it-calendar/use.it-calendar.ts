import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { usePermissions } from "@/features/auth/use.permissions";
import { apiErrorCode } from "@/lib/api";
import { calendarWindow } from "./it-calendar.dates";
import { calendarEntriesParams, calendarQueries } from "./it-calendar.queries";
import { calendarFilterAccess, dropForbiddenFilters, parseCalendarSearch, type CalendarSearch } from "./it-calendar.schema";

export const CALENDAR_TOO_MANY_ENTRIES = "CALENDAR_TOO_MANY_ENTRIES";

export function useCalendarEntries(search: CalendarSearch) {
    const { perms } = usePermissions();
    const params = useMemo(() => calendarEntriesParams(dropForbiddenFilters(search, perms)), [search, perms]);
    const query = useQuery(calendarQueries.entries(params));
    return {
        entries: query.data?.entries,
        holidays: query.data?.holidays,
        window: calendarWindow(search.view, search.date),
        isLoading: query.isLoading,
        isError: query.isError,
        isTooMany: apiErrorCode(query.error) === CALENDAR_TOO_MANY_ENTRIES,
        refetch: query.refetch,
    };
}

export function useCalendarItStaff() {
    const query = useQuery(calendarQueries.itStaff());
    return { staff: query.data?.items, isLoading: query.isLoading };
}

const ROUTE_ID = "/(application)/it-calendar/";
const ROUTE_PATH = "/it-calendar/";

/** URL state of the screen (FD04): the validated search, the filter access of the keys, and the writers. */
export function useCalendarState() {
    const navigate = useNavigate({ from: ROUTE_PATH });
    const { perms } = usePermissions();
    const raw = useSearch({ from: ROUTE_ID });
    const search = useMemo(() => dropForbiddenFilters(parseCalendarSearch(raw), perms), [raw, perms]);
    const access = useMemo(() => calendarFilterAccess(perms), [perms]);

    const patch = useCallback(
        (next: Partial<CalendarSearch>) =>
            navigate({ from: ROUTE_PATH, search: (prev: CalendarSearch) => ({ ...prev, ...next }) }),
        [navigate],
    );
    const hasFilter = search.staff_id !== undefined || search.label !== undefined || search.type !== undefined || search.mine === true;

    return {
        search,
        access,
        hasFilter,
        setView: (view: CalendarSearch["view"]) => patch({ view }),
        setDate: (date: string) => patch({ date }),
        setFilter: (next: Pick<Partial<CalendarSearch>, "staff_id" | "label" | "type" | "mine">) => patch(next),
        resetFilters: () => patch({ staff_id: undefined, label: undefined, type: undefined, mine: undefined }),
    };
}

import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";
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

/**
 * Radix returns focus only to a `DialogTrigger`. The bars are plain buttons, so the dialog keeps the element that held focus when it
 * opened and focuses it again on close (FRM §XVIII, AC35). Spread the result on `DialogContent`.
 */
export function useReturnFocus(fallback?: () => HTMLElement | null) {
    const opener = useRef<HTMLElement | null>(null);
    return {
        onOpenAutoFocus: () => {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        },
        // The opener may be gone (a bar of the day dialog that closed first): then focus the fallback, for example the "+N lainnya" button.
        onCloseAutoFocus: (event: Event) => {
            event.preventDefault();
            const last = opener.current;
            const usable = last !== null && last !== document.body && last.isConnected;
            const target = usable ? last : (fallback?.() ?? null);
            target?.focus();
        },
    };
}

const PHONE_QUERY ="(max-width: 767px)";

function subscribePhone(onChange: () => void): () => void {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
    const media = window.matchMedia(PHONE_QUERY);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
}

const readPhone = (): boolean =>
    typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(PHONE_QUERY).matches;

/** True below `md` (768 px): the screen shows the week agenda and hides the view switch (Q10, DS-L07). */
export function useIsPhone(): boolean {
    return useSyncExternalStore(subscribePhone, readPhone, () => false);
}

const ROUTE_ID ="/(application)/it-calendar/";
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

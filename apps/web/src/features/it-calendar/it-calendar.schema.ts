import { z } from "zod";
import { TicketTypeEnumSchema } from "@ticketing/shared/enums";
import { zCalendarDate, zQueryBool } from "@ticketing/shared/lib/boundary";
import { CalendarLabelEnumSchema } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { PERMISSIONS } from "@/shared/permissions";
import { todayJakarta } from "./it-calendar.dates";

export const CALENDAR_VIEWS = ["month", "week"] as const;
export type CalendarViewDTO = (typeof CALENDAR_VIEWS)[number];

// URL state of the screen (FD04). A bad value falls back to the default: a shared link never breaks the page.
export const QueryCalendarViewSchema = z.object({
    view: z.enum(CALENDAR_VIEWS).optional().catch(undefined),
    date: zCalendarDate.optional().catch(undefined),
    staff_id: z.guid().optional().catch(undefined),
    label: CalendarLabelEnumSchema.optional().catch(undefined),
    type: TicketTypeEnumSchema.optional().catch(undefined),
    mine: zQueryBool.optional().catch(undefined),
});

export type CalendarSearch = Omit<z.infer<typeof QueryCalendarViewSchema>, "view" | "date"> & {
    view: CalendarViewDTO;
    date: string;
};

/** Parse the URL search and fill the defaults: `view=month`, `date` = today in Asia/Jakarta (Q11). `mine=false` is no filter. */
export function parseCalendarSearch(input: unknown, now: Date = new Date()): CalendarSearch {
    const parsed = QueryCalendarViewSchema.parse(input);
    return {
        ...parsed,
        view: parsed.view ?? "month",
        date: parsed.date ?? todayJakarta(now),
        mine: parsed.mine === true ? true : undefined,
    };
}

export interface CalendarFilterAccess {
    /** "Jenis Permintaan": `ticket:read-assigned` or `ticket:read-all` (README BR14). */
    type: boolean;
    /** "Tiket Saya": `ticket:read-own`. */
    mine: boolean;
}

// A hint only: the server refuses a filter that the keys do not allow with 403 CALENDAR_FILTER_FORBIDDEN.
export function calendarFilterAccess(keys: readonly string[]): CalendarFilterAccess {
    const { ticketReadAssigned, ticketReadAll, ticketReadOwn } = PERMISSIONS.ticketing;
    return {
        type: keys.includes(ticketReadAssigned) || keys.includes(ticketReadAll),
        mine: keys.includes(ticketReadOwn),
    };
}

/** Drop the filters that the keys do not allow, so a shared link never reads with a forbidden filter (AC26). */
export function dropForbiddenFilters(search: CalendarSearch, keys: readonly string[]): CalendarSearch {
    const access = calendarFilterAccess(keys);
    return {
        ...search,
        type: access.type ? search.type : undefined,
        mine: access.mine ? search.mine : undefined,
    };
}

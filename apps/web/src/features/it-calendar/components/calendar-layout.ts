import type { ResponseCalendarEntryDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { addDays, daysBetween } from "../it-calendar.dates";

/** The month view shows at most three bars per day; "+N lainnya" holds the rest (BR15). */
export const MONTH_LANE_CAP = 3;

export interface CalendarSegment {
    entry: ResponseCalendarEntryDTO;
    /** One key for every segment of the same bar, across week rows. Index in the sorted list of this answer. */
    key: string;
    /** First and last column (0 = Monday) that the segment covers in its row. */
    startCol: number;
    endCol: number;
    lane: number;
    continuesFromPrev: boolean;
    continuesToNext: boolean;
}

export interface CalendarWeekLayout {
    days: string[];
    /** The segments that fit under the lane cap. */
    segments: CalendarSegment[];
    /** Per column: the count of bars of that day beyond the cap. */
    overflow: number[];
}

const byStartThenLengthThenTitle = (a: ResponseCalendarEntryDTO, b: ResponseCalendarEntryDTO): number =>
    a.start_date.localeCompare(b.start_date) || b.end_date.localeCompare(a.end_date) || a.title.localeCompare(b.title);

/** Bar order inside a day: the earlier `start_date` first, then the longer bar, then the title (ui.md). */
export const sortEntries = (entries: readonly ResponseCalendarEntryDTO[]): ResponseCalendarEntryDTO[] =>
    [...entries].sort(byStartThenLengthThenTitle);

/** Every bar that covers `date`, in grid order, with no cap (the day dialog). */
export const entriesOnDay = (entries: readonly ResponseCalendarEntryDTO[], date: string): ResponseCalendarEntryDTO[] =>
    sortEntries(entries).filter((entry) => entry.start_date <= date && entry.end_date >= date);

/**
 * Split the bars into week rows of the window. A bar keeps one lane for its whole row. `laneCap` hides the lanes from that index
 * on and counts them per day. The window starts on a Monday and ends on a Sunday.
 */
export function buildWeeks(
    entries: readonly ResponseCalendarEntryDTO[],
    window: { from: string; to: string },
    laneCap: number,
): CalendarWeekLayout[] {
    const sorted = sortEntries(entries);
    const weekCount = Math.round((daysBetween(window.from, window.to) + 1) / 7);
    return Array.from({ length: weekCount }, (_, index) => {
        const weekFrom = addDays(window.from, index * 7);
        const weekTo = addDays(weekFrom, 6);
        const days = Array.from({ length: 7 }, (_unused, col) => addDays(weekFrom, col));

        const rowSegments = sorted
            .map((entry, entryIndex) => ({ entry, entryIndex }))
            .filter(({ entry }) => entry.start_date <= weekTo && entry.end_date >= weekFrom)
            .map(({ entry, entryIndex }) => {
                const from = entry.start_date > weekFrom ? entry.start_date : weekFrom;
                const to = entry.end_date < weekTo ? entry.end_date : weekTo;
                return {
                    entry,
                    key: String(entryIndex),
                    startCol: daysBetween(weekFrom, from),
                    endCol: daysBetween(weekFrom, to),
                    continuesFromPrev: entry.start_date < weekFrom,
                    continuesToNext: entry.end_date > weekTo,
                };
            })
            .sort((a, b) => a.startCol - b.startCol || b.endCol - a.endCol || a.entry.title.localeCompare(b.entry.title));

        const lanes: boolean[][] = [];
        const segments: CalendarSegment[] = [];
        const overflow = Array.from({ length: 7 }, () => 0);
        for (const item of rowSegments) {
            let lane = lanes.findIndex((used) => used.slice(item.startCol, item.endCol + 1).every((taken) => !taken));
            if (lane === -1) {
                lane = lanes.length;
                lanes.push(Array.from({ length: 7 }, () => false));
            }
            for (let col = item.startCol; col <= item.endCol; col += 1) lanes[lane]![col] = true;
            if (lane < laneCap) segments.push({ ...item, lane });
            else for (let col = item.startCol; col <= item.endCol; col += 1) overflow[col]! += 1;
        }
        return { days, segments, overflow };
    });
}

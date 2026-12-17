import { MONTH_LANE_CAP, buildWeeks } from "./calendar-layout";
import { CalendarWeekRow, CalendarWeekdayHeader, type CalendarGridProps } from "./calendar-week-grid";

interface CalendarMonthGridProps extends CalendarGridProps {
    /** The `date` of the URL: its month is the shown month. */
    date: string;
}

/** The month view: 5 or 6 week rows, at most three bars per day, "+N lainnya" for the rest (BR15). */
export function CalendarMonthGrid({ entries, window, date, ...rest }: CalendarMonthGridProps) {
    const weeks = buildWeeks(entries, window, MONTH_LANE_CAP);
    return (
        <div className="overflow-hidden rounded-md border bg-card" data-view="month">
            <CalendarWeekdayHeader />
            {weeks.map((week) => (
                <CalendarWeekRow key={week.days[0]} {...rest} week={week} focusMonth={date.slice(0, 7)} laneCap={MONTH_LANE_CAP} minHeightClass="min-h-28" />
            ))}
        </div>
    );
}

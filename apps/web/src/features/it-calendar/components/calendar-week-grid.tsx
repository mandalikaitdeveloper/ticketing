import type { ResponseCalendarEntryDTO, ResponseCalendarHolidayDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { weekdayLabels } from "../it-calendar.dates";
import { CalendarBar } from "./calendar-bar";
import { MONTH_LANE_CAP, buildWeeks, type CalendarWeekLayout } from "./calendar-layout";

export interface CalendarGridProps {
    entries: readonly ResponseCalendarEntryDTO[];
    holidays: readonly ResponseCalendarHolidayDTO[];
    window: { from: string; to: string };
    /** Today in Asia/Jakarta, as `YYYY-MM-DD`. */
    today: string;
    onOpenEntry: (entry: ResponseCalendarEntryDTO) => void;
    onOpenDay: (date: string) => void;
}

export function CalendarWeekdayHeader() {
    return (
        <div className="grid grid-cols-7 border-b bg-muted/40 text-xs font-semibold text-muted-foreground">
            {weekdayLabels.map((label) => (
                <div key={label} className="px-2 py-1.5">
                    {label}
                </div>
            ))}
        </div>
    );
}

interface CalendarWeekRowProps extends Omit<CalendarGridProps, "entries" | "window"> {
    week: CalendarWeekLayout;
    /** `YYYY-MM` of the shown month; days of another month look muted. Omit for the week view. */
    focusMonth?: string;
    laneCap: number;
    minHeightClass: string;
}

// A holiday is a grey cell with its name (DS-C08, AC32). The background layer and the bar layer share one 7-column grid.
export function CalendarWeekRow({ week, holidays, today, focusMonth, laneCap, minHeightClass, onOpenEntry, onOpenDay }: CalendarWeekRowProps) {
    const holidayNames = new Map(holidays.map((holiday) => [holiday.date, holiday.name]));
    return (
        <div className="relative border-b last:border-b-0">
            <div aria-hidden="true" className="absolute inset-0 grid grid-cols-7">
                {week.days.map((date) => (
                    <div key={date} data-holiday={holidayNames.has(date) ? "true" : undefined} className={cn("border-r last:border-r-0", holidayNames.has(date) && "bg-muted")} />
                ))}
            </div>
            <div className={cn("relative grid grid-cols-7 content-start gap-y-1 py-1", minHeightClass)}>
                {week.days.map((date, col) => {
                    const holiday = holidayNames.get(date);
                    const outside = focusMonth !== undefined && !date.startsWith(focusMonth);
                    return (
                        <div key={date} style={{ gridColumn: col + 1, gridRow: 1 }} className="min-w-0 px-1.5 text-xs">
                            <time
                                dateTime={date}
                                className={cn(
                                    "inline-flex size-5 items-center justify-center rounded-full font-semibold",
                                    outside && "text-muted-foreground",
                                    date === today && "bg-primary text-primary-foreground",
                                )}
                            >
                                {Number(date.slice(8, 10))}
                            </time>
                            {holiday ? <span className="ml-1 text-[11px] text-muted-foreground">{holiday}</span> : null}
                        </div>
                    );
                })}
                {week.segments.map((segment) => (
                    <div
                        key={`${segment.key}-${segment.startCol}`}
                        style={{ gridColumn: `${segment.startCol + 1} / ${segment.endCol + 2}`, gridRow: segment.lane + 2 }}
                        className="min-w-0"
                    >
                        <CalendarBar segment={segment} onOpen={onOpenEntry} />
                    </div>
                ))}
                {week.overflow.map((count, col) =>
                    count > 0 ? (
                        <div key={week.days[col]} style={{ gridColumn: col + 1, gridRow: laneCap + 2 }} className="min-w-0 px-1">
                            <Button type="button" variant="ghost" size="xs" className="h-6 px-1 text-xs text-muted-foreground" onClick={() => onOpenDay(week.days[col]!)}>
                                +{count} lainnya
                            </Button>
                        </div>
                    ) : null,
                )}
            </div>
        </div>
    );
}

/** The week view: one Monday-to-Sunday row, every bar shown (BR15). */
export function CalendarWeekGrid({ entries, window, ...rest }: CalendarGridProps) {
    const [week] = buildWeeks(entries, window, Number.POSITIVE_INFINITY);
    return (
        <div className="overflow-hidden rounded-md border bg-card" data-view="week">
            <CalendarWeekdayHeader />
            {week ? <CalendarWeekRow {...rest} week={week} laneCap={MONTH_LANE_CAP} minHeightClass="min-h-64" /> : null}
        </div>
    );
}

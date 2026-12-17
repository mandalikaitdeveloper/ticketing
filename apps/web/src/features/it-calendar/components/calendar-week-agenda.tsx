import { cn } from "@/lib/utils";
import { addDays, formatDayTitle } from "../it-calendar.dates";
import { CalendarBar } from "./calendar-bar";
import { entriesOnDay } from "./calendar-layout";
import type { CalendarGridProps } from "./calendar-week-grid";

/** The phone view (below `md`): seven day sections, Monday to Sunday, every bar a full-width row (Q10, DS-L07). */
export function CalendarWeekAgenda({ entries, holidays, window, today, onOpenEntry }: CalendarGridProps) {
    const days = Array.from({ length: 7 }, (_, index) => addDays(window.from, index));
    return (
        // `grid-cols-[minmax(0,1fr)]`: an `auto` track grows to the min-content of a long title (the buttons do not wrap) and
        // pushes the cards out of the viewport (QA r2, 375 px). The same track rule is on the bar list and in the day dialog.
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3" data-view="agenda">
            {days.map((date) => {
                const holiday = holidays.find((item) => item.date === date);
                const bars = entriesOnDay(entries, date);
                const titleId = `agenda-${date}`;
                return (
                    <section key={date} aria-labelledby={titleId} className={cn("min-w-0 rounded-md border p-3", holiday && "bg-muted")}>
                        <h3 id={titleId} className={cn("text-sm font-semibold", date === today && "text-primary")}>
                            {formatDayTitle(date)}
                        </h3>
                        {holiday ? <p className="text-xs text-muted-foreground">{holiday.name}</p> : null}
                        <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1.5">
                            {bars.length === 0 ? (
                                <p className="text-sm text-muted-foreground">Tidak ada pekerjaan.</p>
                            ) : (
                                bars.map((entry, index) => (
                                    <CalendarBar key={`${entry.detail?.number ?? "x"}-${entry.start_date}-${index}`} segment={{ entry, continuesFromPrev: false, continuesToNext: false }} onOpen={onOpenEntry} block />
                                ))
                            )}
                        </div>
                    </section>
                );
            })}
        </div>
    );
}

import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ResponseCalendarEntryDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/components/providers/page-title";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatPeriod, shiftCalendarDate, todayJakarta } from "../it-calendar.dates";
import { CALENDAR_VIEWS, type CalendarViewDTO } from "../it-calendar.labels";
import { useCalendarEntries, useCalendarItStaff, useCalendarState, useIsPhone } from "../use.it-calendar";
import { CalendarDayDialog } from "./calendar-day-dialog";
import { CalendarFilters } from "./calendar-filters";
import { CalendarMonthGrid } from "./calendar-month-grid";
import { CalendarEmpty, CalendarError, CalendarSkeleton, CalendarTooMany } from "./calendar-states";
import { CalendarSummaryDialog } from "./calendar-summary-dialog";
import { CalendarWeekAgenda } from "./calendar-week-agenda";
import { CalendarWeekGrid } from "./calendar-week-grid";

const VIEW_TEXT: Record<CalendarViewDTO, string> = { month: "Bulan", week: "Minggu" };

// Floorplan: list report with a calendar as the data region (DS-F01). Read only: no primary action (BR2, DS-B01).
export function ItCalendarPage() {
    usePageTitle("Kalender IT");
    const state = useCalendarState();
    const isPhone = useIsPhone();
    const view: CalendarViewDTO = isPhone ? "week" : state.search.view;
    const search = useMemo(() => ({ ...state.search, view }), [state.search, view]);
    const data = useCalendarEntries(search);
    const staff = useCalendarItStaff();
    const today = todayJakarta();
    const [selected, setSelected] = useState<ResponseCalendarEntryDTO | null>(null);
    const [dayDate, setDayDate] = useState<string | null>(null);
    const entries = data.entries ?? [];
    const holidays = data.holidays ?? [];
    // The "+N lainnya" button that opened the day dialog: focus goes back to it when the summary opened from the day dialog closes.
    const dayOpener = useRef<HTMLElement | null>(null);
    const gridProps = {
        entries,
        holidays,
        window: data.window,
        today,
        onOpenEntry: setSelected,
        onOpenDay: (date: string) => {
            dayOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            setDayDate(date);
        },
    };

    return (
        <div className="flex flex-col gap-4">
            <header>
                <h1 className="text-xl font-semibold">Kalender IT</h1>
                <p className="text-sm text-muted-foreground">Pekerjaan tim IT dari tiket yang sudah ditugaskan.</p>
            </header>

            <CalendarFilters
                search={state.search}
                access={state.access}
                hasFilter={state.hasFilter}
                staff={staff.staff ?? []}
                onChange={state.setFilter}
                onReset={state.resetFilters}
            />

            <div className="flex flex-wrap items-center gap-2">
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button type="button" variant="outline" size="icon" aria-label="Sebelumnya" onClick={() => state.setDate(shiftCalendarDate(view, search.date, -1))}>
                            <ChevronLeft aria-hidden="true" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Sebelumnya</TooltipContent>
                </Tooltip>
                <h2 className="min-w-36 text-center text-base font-semibold" aria-live="polite">
                    {formatPeriod(view, search.date)}
                </h2>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button type="button" variant="outline" size="icon" aria-label="Berikutnya" onClick={() => state.setDate(shiftCalendarDate(view, search.date, 1))}>
                            <ChevronRight aria-hidden="true" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Berikutnya</TooltipContent>
                </Tooltip>
                <Button type="button" variant="outline" size="sm" onClick={() => state.setDate(today)}>
                    Hari Ini
                </Button>
                {isPhone ? null : (
                    <Tabs value={view} onValueChange={(next) => state.setView(next as CalendarViewDTO)} className="ml-auto">
                        <TabsList aria-label="Tampilan kalender">
                            {CALENDAR_VIEWS.map((item) => (
                                <TabsTrigger key={item} value={item}>
                                    {VIEW_TEXT[item]}
                                </TabsTrigger>
                            ))}
                        </TabsList>
                    </Tabs>
                )}
            </div>

            {data.isLoading ? (
                <CalendarSkeleton />
            ) : data.isTooMany ? (
                <CalendarTooMany />
            ) : data.isError ? (
                <CalendarError onRetry={() => void data.refetch()} />
            ) : entries.length === 0 ? (
                <CalendarEmpty hasFilter={state.hasFilter} onReset={state.resetFilters} />
            ) : isPhone ? (
                <CalendarWeekAgenda {...gridProps} />
            ) : view === "month" ? (
                <CalendarMonthGrid {...gridProps} date={search.date} />
            ) : (
                <CalendarWeekGrid {...gridProps} />
            )}

            <CalendarDayDialog
                date={dayDate}
                entries={entries}
                holidays={holidays}
                onOpenEntry={(entry) => {
                    setDayDate(null);
                    setSelected(entry);
                }}
                onClose={() => setDayDate(null)}
            />
            <CalendarSummaryDialog entry={selected} onClose={() => setSelected(null)} returnFocusFallback={() => dayOpener.current} />
        </div>
    );
}

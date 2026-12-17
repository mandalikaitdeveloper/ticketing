import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatPeriod, shiftCalendarDate, todayJakarta } from "../it-calendar.dates";
import { CALENDAR_VIEWS, type CalendarViewDTO } from "../it-calendar.schema";
import { useCalendarEntries, useCalendarState, useIsPhone } from "../use.it-calendar";
import { CalendarMonthGrid } from "./calendar-month-grid";
import { CalendarWeekGrid } from "./calendar-week-grid";

const VIEW_TEXT: Record<CalendarViewDTO, string> = { month: "Bulan", week: "Minggu" };

// Floorplan: list report with a calendar as the data region (DS-F01). Read only: no primary action (BR2, DS-B01).
export function ItCalendarPage() {
    const state = useCalendarState();
    const isPhone = useIsPhone();
    const view: CalendarViewDTO = isPhone ? "week" : state.search.view;
    const search = useMemo(() => ({ ...state.search, view }), [state.search, view]);
    const data = useCalendarEntries(search);
    const today = todayJakarta();
    const gridProps = {
        entries: data.entries ?? [],
        holidays: data.holidays ?? [],
        window: data.window,
        today,
        onOpenEntry: () => undefined,
        onOpenDay: () => undefined,
    };

    return (
        <div className="flex flex-col gap-4">
            <header>
                <h1 className="text-xl font-semibold">Kalender IT</h1>
                <p className="text-sm text-muted-foreground">Pekerjaan tim IT dari tiket yang sudah ditugaskan.</p>
            </header>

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

            {view === "month" ? <CalendarMonthGrid {...gridProps} date={search.date} /> : <CalendarWeekGrid {...gridProps} />}
        </div>
    );
}

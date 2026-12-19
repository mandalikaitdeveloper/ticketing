import type { ResponseCalendarEntryDTO, ResponseCalendarHolidayDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDayTitle } from "../it-calendar.dates";
import { useReturnFocus } from "../use.it-calendar";
import { CalendarBar } from "./calendar-bar";
import { entriesOnDay } from "./calendar-layout";

interface CalendarDayDialogProps {
    /** The day to show, or null when the dialog is closed. */
    date: string | null;
    entries: readonly ResponseCalendarEntryDTO[];
    holidays: readonly ResponseCalendarHolidayDTO[];
    /** Opens the summary; the page closes this dialog first (the summary replaces it). */
    onOpenEntry: (entry: ResponseCalendarEntryDTO) => void;
    onClose: () => void;
}

/** Every bar of one day of the month view, with no cap (AC34). It opens from "+N lainnya". */
export function CalendarDayDialog({ date, entries, holidays, onOpenEntry, onClose }: CalendarDayDialogProps) {
    const holiday = date ? holidays.find((item) => item.date === date) : undefined;
    const returnFocus = useReturnFocus();
    return (
        <Dialog open={date !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
            <DialogContent {...returnFocus} showCloseButton={false} className="max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:grid-rows-[auto_1fr_auto] max-sm:rounded-none sm:max-w-md">
                {date ? (
                    <>
                        <DialogHeader>
                            <DialogTitle>{formatDayTitle(date)}</DialogTitle>
                            <DialogDescription className={holiday ? undefined : "sr-only"}>
                                {holiday ? `Hari libur: ${holiday.name}` : "Pekerjaan IT pada hari ini."}
                            </DialogDescription>
                        </DialogHeader>
                        <ul className="grid grid-cols-[minmax(0,1fr)] content-start gap-1.5">
                            {entriesOnDay(entries, date).map((entry, index) => (
                                <li key={`${entry.detail?.number ?? "x"}-${entry.start_date}-${index}`}>
                                    <CalendarBar segment={{ entry, continuesFromPrev: false, continuesToNext: false }} onOpen={onOpenEntry} block />
                                </li>
                            ))}
                        </ul>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={onClose}>
                                Tutup
                            </Button>
                        </DialogFooter>
                    </>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}

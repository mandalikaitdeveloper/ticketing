import { Link } from "@tanstack/react-router";
import type { ResponseCalendarEntryDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { helperNames } from "@/features/ticket/ticket.labels";
import { cn } from "@/lib/utils";
import { formatDateRange } from "../it-calendar.dates";
import { CALENDAR_LABEL_CLASS, CALENDAR_LABEL_TEXT, CALENDAR_PRIORITY_TEXT } from "../it-calendar.labels";
import { useReturnFocus } from "../use.it-calendar";

interface CalendarSummaryDialogProps {
    entry: ResponseCalendarEntryDTO | null;
    onClose: () => void;
    /** Where focus goes when the opener is gone, for example the button that opened the day dialog. */
    returnFocusFallback?: () => HTMLElement | null;
}

const departmentText = (department: ResponseCalendarEntryDTO["department"]): string =>
    department?.display_name || department?.slug || "Tanpa departemen";

function Field({ name, children }: { name: string; children: React.ReactNode }) {
    return (
        <div className="grid grid-cols-[7rem_1fr] items-center gap-2 text-sm">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="min-w-0 break-words font-medium">{children}</dd>
        </div>
    );
}

/**
 * The fields of one bar (DS-F04). Read only: the only action is "Buka Tiket", a plain link to `/ticket/<number>`, shown when the server says
 * `can_open`. The row of the number, priority, and "Lewat Target" shows only when the server sent `detail` (BR9). The title is text (BR22).
 */
export function CalendarSummaryDialog({ entry, onClose, returnFocusFallback }: CalendarSummaryDialogProps) {
    const detail = entry?.detail ?? null;
    const returnFocus = useReturnFocus(returnFocusFallback);
    return (
        <Dialog open={entry !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
            <DialogContent {...returnFocus} showCloseButton={false} className="max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:grid-rows-[auto_1fr_auto] max-sm:rounded-none sm:max-w-md">
                {entry ? (
                    <>
                        <DialogHeader>
                            <DialogTitle className="break-words">{entry.title}</DialogTitle>
                            <DialogDescription className="sr-only">Ringkasan pekerjaan IT dari kalender.</DialogDescription>
                        </DialogHeader>
                        <dl className="grid content-start gap-2">
                            <Field name="Keterangan">
                                <Badge variant="outline" className={cn(CALENDAR_LABEL_CLASS[entry.label])}>
                                    {CALENDAR_LABEL_TEXT[entry.label]}
                                </Badge>
                            </Field>
                            <Field name="Tanggal">{formatDateRange(entry.start_date, entry.end_date)}</Field>
                            <Field name="Departemen">{departmentText(entry.department)}</Field>
                            <Field name="Staf IT">{entry.assignee.name}</Field>
                            {entry.helpers.length > 0 ? <Field name="Pendamping">{helperNames(entry.helpers)}</Field> : null}
                            {detail ? (
                                <Field name="Tiket">
                                    <span className="flex flex-wrap items-center gap-2">
                                        <span>TKT-{detail.number}</span>
                                        <span>{CALENDAR_PRIORITY_TEXT[detail.priority]}</span>
                                        {detail.is_overdue ? <Badge variant="destructive">Lewat Target</Badge> : null}
                                    </span>
                                </Field>
                            ) : null}
                        </dl>
                        <DialogFooter className="gap-2">
                            <Button type="button" variant="outline" onClick={onClose}>
                                Tutup
                            </Button>
                            {entry.can_open && detail ? (
                                <Button asChild>
                                    <Link to="/ticket/$number" params={{ number: String(detail.number) }}>Buka Tiket</Link>
                                </Button>
                            ) : null}
                        </DialogFooter>
                    </>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}

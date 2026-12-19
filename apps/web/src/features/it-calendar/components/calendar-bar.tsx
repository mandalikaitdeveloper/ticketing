import { Check, Clock } from "lucide-react";
import type { ResponseCalendarEntryDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CALENDAR_LABEL_CLASS, CALENDAR_LABEL_TEXT } from "../it-calendar.labels";
import type { CalendarSegment } from "./calendar-layout";

interface CalendarBarProps {
    segment: Pick<CalendarSegment, "entry" | "continuesFromPrev" | "continuesToNext">;
    onOpen: (entry: ResponseCalendarEntryDTO) => void;
    /** A full-width row (the phone agenda and the day dialog) keeps rounded corners. */
    block?: boolean;
}

/**
 * One bar: "title · assignee +N" (N helpers, AC103) over the label color (DS-C08, DS-A05). The title is plain text, so markup in it never runs (AC43).
 * A bar that crosses a week edge continues on the next row; the continued part is not a second Tab stop.
 */
export function CalendarBar({ segment, onOpen, block = false }: CalendarBarProps) {
    const { entry, continuesFromPrev, continuesToNext } = segment;
    return (
        <Button
            type="button"
            variant="ghost"
            size="xs"
            data-label={entry.label}
            tabIndex={continuesFromPrev ? -1 : undefined}
            aria-hidden={continuesFromPrev ? true : undefined}
            onClick={() => onOpen(entry)}
            className={cn(
                // `min-w-0 max-w-full`: the button is `whitespace-nowrap`, so without them a long title sets the width of the bar.
                "h-6 w-full min-w-0 max-w-full justify-start gap-1 border px-1.5 text-xs font-medium hover:bg-transparent hover:text-current",
                CALENDAR_LABEL_CLASS[entry.label],
                block ? "h-8 rounded-md" : cn(continuesFromPrev ? "rounded-l-none border-l-0" : "rounded-l-sm", continuesToNext ? "rounded-r-none border-r-0" : "rounded-r-sm"),
            )}
        >
            {entry.label === "waiting_requester" ? <Clock aria-hidden="true" /> : null}
            {entry.label === "done" ? <Check aria-hidden="true" /> : null}
            {/* Three spans: the title shrinks first, the PIC keeps some room, "+N" never shrinks (AC103). The space text nodes are not drawn in a flex row; they keep the accessible name "title · PIC +N". */}
            <span className="min-w-0 shrink-[3] truncate">{entry.title}</span>{" "}
            <span className="min-w-0 max-w-[40%] shrink truncate">· {entry.assignee?.name ?? "–"}</span>
            {entry.assignee && entry.helpers.length ? (
                <>
                    {" "}
                    <span className="shrink-0">+{entry.helpers.length}</span>
                </>
            ) : null}{" "}
            {/* DS-A05: the status is visible text next to the color and icon; it truncates first when the bar is narrow. */}
            <span className="ml-auto max-w-[45%] shrink truncate pl-1 text-[11px] font-semibold opacity-90">{CALENDAR_LABEL_TEXT[entry.label]}</span>
        </Button>
    );
}

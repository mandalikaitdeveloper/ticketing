import { z } from "zod";
import { CalendarLabelEnumSchema, type CalendarLabelDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { TicketTypeEnumSchema, type TicketPriorityDTO, type TicketTypeDTO } from "@ticketing/shared/enums";
import { zCalendarDate, zQueryBool } from "@ticketing/shared/lib/boundary";

export const CALENDAR_VIEWS = ["month", "week"] as const;
export type CalendarViewDTO = (typeof CALENDAR_VIEWS)[number];

// URL state of the screen (FD04), not a wire schema: it reuses the shared field schemas (same pattern as `CategorySearchSchema`).
// A bad value falls back to the default, so a shared link never breaks the page.
export const CalendarSearchSchema = z.object({
    view: z.enum(CALENDAR_VIEWS).optional().catch(undefined),
    date: zCalendarDate.optional().catch(undefined),
    staff_id: z.guid().optional().catch(undefined),
    label: CalendarLabelEnumSchema.optional().catch(undefined),
    type: TicketTypeEnumSchema.optional().catch(undefined),
    mine: zQueryBool.optional().catch(undefined),
});

export const CALENDAR_LABEL_TEXT: Record<CalendarLabelDTO, string> = {
    scheduled: "Dijadwalkan",
    in_progress: "Dikerjakan",
    waiting_requester: "Menunggu Pemohon",
    done: "Selesai",
};

// FRM §XIX mapped to the existing status tokens (DS-C08). The text is always shown next to the color (DS-A05).
export const CALENDAR_LABEL_CLASS: Record<CalendarLabelDTO, string> = {
    scheduled: "border-info/25 bg-info/10 text-info",
    in_progress: "border-warning/25 bg-warning/10 text-warning",
    waiting_requester: "border-warning/25 bg-warning/10 text-warning",
    done: "border-success/25 bg-success/10 text-success",
};

export const CALENDAR_PRIORITY_TEXT: Record<TicketPriorityDTO, string> = {
    high: "Tinggi",
    medium: "Sedang",
    low: "Rendah",
};

export const CALENDAR_TYPE_TEXT: Record<TicketTypeDTO, string> = {
    incident: "Gangguan",
    service: "Permintaan Layanan",
    access: "Permintaan Akses",
    project: "Permintaan Proyek",
};

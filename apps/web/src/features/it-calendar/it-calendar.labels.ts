import type { CalendarLabelDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import type { TicketPriorityDTO, TicketTypeDTO } from "@ticketing/shared/enums";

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

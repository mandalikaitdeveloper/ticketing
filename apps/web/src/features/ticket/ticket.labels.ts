import type { TicketChangeTypeDTO, TicketPriorityDTO, TicketStatusDTO, TicketTypeDTO } from "@ticketing/shared/enums";

export const TICKET_STATUS_LABELS: Record<TicketStatusDTO, string> = {
    new: "Baru",
    in_progress: "Diproses",
    waiting_requester: "Menunggu Pemohon",
    resolved: "Selesai",
    closed: "Ditutup",
    rejected: "Ditolak",
    cancelled: "Dibatalkan",
};

export const TICKET_TYPE_LABELS: Record<TicketTypeDTO, string> = {
    incident: "Gangguan",
    service: "Permintaan Layanan",
    access: "Permintaan Akses",
    project: "Permintaan Proyek",
};

export const TICKET_PRIORITY_LABELS: Record<TicketPriorityDTO, string> = {
    high: "Tinggi",
    medium: "Sedang",
    low: "Rendah",
};

export const TICKET_CHANGE_LABELS: Record<TicketChangeTypeDTO, string> = {
    created: "Dibuat",
    edited: "Diubah",
    cancelled: "Dibatalkan",
};

export const ticketNumber = (number: number) => `TKT-${number}`;

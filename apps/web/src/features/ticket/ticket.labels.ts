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
    replied: "Dibalas",
    reply_deleted: "Balasan dihapus",
    attachment_deleted: "Lampiran dihapus",
    assigned: "Ditugaskan",
    reassigned: "Ditugaskan ulang",
    rejected: "Ditolak",
    reclassified: "Jenis atau kategori diubah",
    reprioritized: "Prioritas atau target diubah",
    started: "Mulai diproses",
    info_requested: "Informasi diminta",
    answered: "Informasi diterima",
    resolved: "Selesai",
    reopened: "Dibuka kembali",
    closed: "Ditutup",
    priority_dropped: "Prioritas turun otomatis",
    closed_no_response: "Ditutup tanpa tanggapan",
};

export const ticketNumber = (number: number) => `TKT-${number}`;

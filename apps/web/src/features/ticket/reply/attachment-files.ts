import {
    TICKET_ATTACHMENT_KIND_MAP, TICKET_ATTACHMENT_MAX_BYTES, TICKET_ATTACHMENT_MAX_FILES, TICKET_ATTACHMENT_MIN_BYTES,
} from "@ticketing/shared/ticket/ticket.schema";
import { ApiClientError } from "@/lib/api";

const formats = Object.values(TICKET_ATTACHMENT_KIND_MAP).map(({ extension, content_type: contentType }) => ({
    extension, mimeType: contentType.split(";")[0],
}));
export const TICKET_ATTACHMENT_ACCEPT = formats.map((format) => format.mimeType).join(",");
const SIZE_LABEL = Math.ceil(TICKET_ATTACHMENT_MAX_BYTES / 1024 ** 2);

export function attachmentError(files: readonly File[]): string | null {
    if (files.length > TICKET_ATTACHMENT_MAX_FILES) return `Maksimal ${TICKET_ATTACHMENT_MAX_FILES} file. Keluarkan satu file dulu.`;
    for (const file of files) {
        if (file.size < TICKET_ATTACHMENT_MIN_BYTES) return `${file.name} kosong. Pilih file lain.`;
        if (file.size > TICKET_ATTACHMENT_MAX_BYTES) return `${file.name} lebih dari ${SIZE_LABEL} MB. Pilih file yang lebih kecil.`;
        const extension = file.name.split(".").at(-1)?.toLowerCase();
        const mimeType = file.type.split(";")[0];
        const known = formats.some((format) => (format.extension === extension || (format.extension === "jpg" && extension === "jpeg"))
            && (!file.type || format.mimeType === mimeType));
        if (!known) return `${file.name} bukan PDF, JPG, PNG, atau TXT. Pilih file lain.`;
    }
    return null;
}

export function ticketMultipart(fields: Record<string, string | number>, files: readonly File[]): FormData {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
    files.forEach((file) => form.append("files", file));
    return form;
}

export function uploadError(error: unknown, files: readonly File[]): { message: string; field?: boolean } | undefined {
    if (error instanceof TypeError) return { message: "Unggahan terputus. Isian dan file Anda masih ada. Coba kirim lagi." };
    if (!(error instanceof ApiClientError)) return;
    if (error.status === 413) return { message: "Ukuran unggahan terlalu besar. Kurangi jumlah atau ukuran file." };
    if (error.status === 502) return { message: "File belum bisa disimpan. Coba kirim lagi." };
    const body = error.body;
    if (error.status !== 422 || !body || typeof body !== "object" || !("details" in body) || !Array.isArray(body.details)) return;
    for (const issue of body.details) {
        if (!issue || typeof issue !== "object" || !("path" in issue)) continue;
        const path = Array.isArray(issue.path) ? issue.path : String(issue.path).split(".");
        if (path[0] !== "files") continue;
        const file = files[Number(path[1])];
        return { field: true, message: file
            ? `File ${file.name} tidak dapat diterima. Pilih file PDF, JPG, PNG, atau TXT.`
            : "Lampiran tidak dapat diterima. Periksa jenis, jumlah, dan ukuran file." };
    }
}

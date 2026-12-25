import { TICKET_BOARD_ERROR } from "@ticketing/shared/ticket/board/board.schema";
import { apiErrorCode, type ApiClientError } from "@/lib/api";

export const BOARD_READ_ONLY_TEXT = "Tiket tidak aktif lagi. Papan sekarang hanya bisa dibaca.";
export const BOARD_COLUMN_LIMIT_TEXT = "Papan sudah punya 10 kolom.";
export const BOARD_COLUMN_NAME_TAKEN_TEXT = "Nama kolom sudah dipakai di papan ini.";
export const BOARD_ASSIGNEE_INVALID_TEXT = "Pilih PIC atau Pendamping tiket ini.";

const TEXT_BY_CODE: Readonly<Record<string, string>> = {
    [TICKET_BOARD_ERROR.BOARD_READ_ONLY]: BOARD_READ_ONLY_TEXT,
    [TICKET_BOARD_ERROR.BOARD_COLUMN_NOT_EMPTY]: "Pindahkan semua kartu dari kolom ini dulu.",
    [TICKET_BOARD_ERROR.BOARD_DONE_COLUMN]: "Kolom selesai tidak bisa dihapus.",
    [TICKET_BOARD_ERROR.BOARD_COLUMN_LIMIT]: BOARD_COLUMN_LIMIT_TEXT,
    [TICKET_BOARD_ERROR.BOARD_COLUMN_NAME_TAKEN]: BOARD_COLUMN_NAME_TAKEN_TEXT,
    [TICKET_BOARD_ERROR.BOARD_CARD_LIMIT]: "Papan sudah punya 200 kartu.",
    [TICKET_BOARD_ERROR.BOARD_EXISTS]: "Papan sudah dibuat. Papan dimuat ulang.",
    [TICKET_BOARD_ERROR.BOARD_EDIT_FORBIDDEN]: "Anda tidak bisa mengubah papan ini.",
};

/** The toast text of a failed board write (ui.md → States). */
export function boardErrorText(error: ApiClientError): string {
    if (error.status === 404) return "Kartu atau kolom sudah tidak ada. Papan dimuat ulang.";
    return TEXT_BY_CODE[apiErrorCode(error) ?? ""] ?? error.message;
}

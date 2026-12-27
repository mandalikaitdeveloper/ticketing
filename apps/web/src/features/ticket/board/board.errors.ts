import { TICKET_BOARD_ERROR } from "@ticketing/shared/ticket/board/board.schema";
import { ApiClientError, apiErrorCode } from "@/lib/api";

/** The viewer may not read this board: the tab hides until a GET answers again. */
export const isBoardDenied = (error: unknown): boolean =>
    error instanceof ApiClientError && (error.status === 403 || error.status === 404);

/** For a form error whose answer names no field. */
export const BOARD_SAVE_FAILED_TEXT = "Perubahan tidak dapat disimpan. Coba lagi.";
export const BOARD_READ_ONLY_TEXT = "Tiket tidak aktif lagi. Papan sekarang hanya bisa dibaca.";
export const BOARD_EDIT_FORBIDDEN_TEXT = "Anda tidak bisa mengubah papan ini.";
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
    [TICKET_BOARD_ERROR.BOARD_EDIT_FORBIDDEN]: BOARD_EDIT_FORBIDDEN_TEXT,
    [TICKET_BOARD_ERROR.BOARD_NOT_FOUND]: "Papan belum dibuat. Papan dimuat ulang.",
    TICKET_NOT_FOUND: "Tiket tidak ditemukan atau Anda tidak punya akses lagi.",
};

/** The text of an open dialog after the board turned read only: the code of the refused write names the reason (ui.md → States). */
export const boardLockedText = (refusedCode: string | undefined): string =>
    refusedCode === TICKET_BOARD_ERROR.BOARD_EDIT_FORBIDDEN ? BOARD_EDIT_FORBIDDEN_TEXT : BOARD_READ_ONLY_TEXT;

/** The toast text of a failed board write (ui.md → States). */
export function boardErrorText(error: ApiClientError): string {
    // A network failure has only the English text of the browser (FS06).
    if (!(error instanceof ApiClientError)) return "Terjadi kesalahan. Silakan coba lagi.";
    const text = TEXT_BY_CODE[apiErrorCode(error) ?? ""];
    if (text) return text;
    if (error.status === 404) return "Kartu atau kolom sudah tidak ada. Papan dimuat ulang.";
    return error.message;
}

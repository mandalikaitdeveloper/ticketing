import { SsoErrorReasonSchema } from "@ticketing/shared/auth/auth.schema";
import type { SsoErrorReasonDTO } from "./auth.schema";

export const SSO_ERROR_MESSAGES: Record<SsoErrorReasonDTO, string> = {
  access_denied: "Akun Anda tidak punya akses ke Ticketing. Hubungi admin ERP.",
  invalid_request: "Permintaan masuk tidak valid atau sudah kedaluwarsa. Coba lagi.",
  provider_error: "ERP tidak dapat dihubungi. Coba lagi beberapa saat lagi.",
};

const SSO_ERROR_GENERIC_MESSAGE = "Proses masuk tidak berhasil. Coba lagi.";

/** Text for the `reason` search param. An unknown value shows the generic text and is never rendered itself. */
export function ssoErrorMessage(reason: string | undefined): string {
  const known = SsoErrorReasonSchema.safeParse(reason);
  return known.success ? SSO_ERROR_MESSAGES[known.data] : SSO_ERROR_GENERIC_MESSAGE;
}

export const AUTO_LOGIN_STOPPED_MESSAGE = "Masuk otomatis dihentikan karena terlalu banyak percobaan. Klik Coba Lagi untuk masuk.";

export const LOGOUT_INCOMPLETE_TITLE = "Keluar belum selesai";
export const LOGOUT_INCOMPLETE_MESSAGE =
  "Anda sudah keluar dari Ticketing, tetapi ERP tidak dapat dihubungi. Sesi ERP Anda mungkin masih aktif. Tutup browser agar akun Anda tidak dipakai orang lain.";

import { z } from "zod";
import { rejectUnknownField, rejectUnknownKey } from "../lib/list-query.js";

// A browser navigation or a form post carries these text values. Each one names its parameter in the type message.
const textParam = (name: string) => z.string({ message: `Parameter ${name} tidak valid` });

// Refresh and logout read the token from the HttpOnly cookie only (FS02). The body is an empty object; a stray field is dropped.
export const RequestRefreshSchema = z.object({}, { error: rejectUnknownField });
export type RequestRefreshDTO = z.infer<typeof RequestRefreshSchema>;

// The refresh answer carries the access token only. The refresh token travels in the HttpOnly cookie (FS02).
export const ResponseRefreshSchema = z.object({
  accessToken: z.string().min(1),
  accessTokenExpiresIn: z.number().int().positive(),
}).strict();
export type ResponseRefreshDTO = z.infer<typeof ResponseRefreshSchema>;

// SSO callback failure shown on the login page (docs/modules/auth/api.md).
export const SSO_ERROR_REASON = ["access_denied", "invalid_request", "provider_error"] as const;
export const SsoErrorReasonSchema = z.enum(SSO_ERROR_REASON);
export type SsoErrorReasonDTO = z.infer<typeof SsoErrorReasonSchema>;

export const ResponseLogoutSchema = z.object({ end_session_url: z.url() }).strict();
export type ResponseLogoutDTO = z.infer<typeof ResponseLogoutSchema>;

// Browser navigations of the SSO login (docs/modules/auth/api.md). Every field is optional and bounded:
// the callback must answer with a redirect, never a validation envelope.
export const RequestSsoLoginQuerySchema = z.object({
  return_to: textParam("return_to").max(2048, "Parameter return_to terlalu panjang").optional(),
}, { error: rejectUnknownKey });
export type RequestSsoLoginQueryDTO = z.infer<typeof RequestSsoLoginQuerySchema>;

export const RequestSsoCallbackQuerySchema = z.object({
  code: textParam("code").max(2048, "Parameter code terlalu panjang").optional(),
  state: textParam("state").max(512, "Parameter state terlalu panjang").optional(),
  error: textParam("error").max(100, "Parameter error terlalu panjang").optional(),
  iss: textParam("iss").max(2048, "Parameter iss terlalu panjang").optional(),
}, { error: rejectUnknownKey });
export type RequestSsoCallbackQueryDTO = z.infer<typeof RequestSsoCallbackQuerySchema>;

// ERP posts the signed logout token as a form field (OIDC Back-Channel Logout 1.0 §2.5).
export const RequestBackchannelLogoutSchema = z.object({
  logout_token: textParam("logout_token").min(1, "Parameter logout_token wajib diisi").max(8192, "Parameter logout_token terlalu panjang"),
}, { error: rejectUnknownKey });
export type RequestBackchannelLogoutDTO = z.infer<typeof RequestBackchannelLogoutSchema>;

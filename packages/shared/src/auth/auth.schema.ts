import { z } from "zod";

// Refresh and logout read the token from the HttpOnly cookie only (FS02). The body is an empty object; a stray field is dropped.
export const RequestRefreshSchema = z.object({});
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
  return_to: z.string().max(2048).optional(),
});
export type RequestSsoLoginQueryDTO = z.infer<typeof RequestSsoLoginQuerySchema>;

export const RequestSsoCallbackQuerySchema = z.object({
  code: z.string().max(2048).optional(),
  state: z.string().max(512).optional(),
  error: z.string().max(100).optional(),
  iss: z.string().max(2048).optional(),
});
export type RequestSsoCallbackQueryDTO = z.infer<typeof RequestSsoCallbackQuerySchema>;

// ERP posts the signed logout token as a form field (OIDC Back-Channel Logout 1.0 §2.5).
export const RequestBackchannelLogoutSchema = z.object({
  logout_token: z.string().min(1).max(8192),
});
export type RequestBackchannelLogoutDTO = z.infer<typeof RequestBackchannelLogoutSchema>;

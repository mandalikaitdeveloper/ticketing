import { z } from "zod";
import { noControlCharacters, stripControlCharacters } from "@ticketing/shared/lib/text";
export * from "@ticketing/shared/auth/auth.schema";

// Internal schemas: the login record in Redis and the ID token claims Ticketing reads. The limits match the
// SsoSession columns (docs/modules/auth/data.md).

export const SsoLoginRecordSchema = z.strictObject({
    state: z.string().min(1),
    verifier: z.string().min(1),
    nonce: z.string().min(1),
    return_to: z.string(),
});
export type SsoLoginRecordDTO = z.input<typeof SsoLoginRecordSchema>;

/** The login id comes from a cookie: only the generated shape may reach a Redis key. */
export const SsoLoginIdSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export type SsoLoginIdDTO = z.input<typeof SsoLoginIdSchema>;

// Postgres refuses a NUL byte in text (L201). The identity claims (sub, sid, email) refuse a control character: the login fails with
// the same `invalid_request` as any bad claim. The display claims (name, division, position) lose their control characters, so a
// stray byte from the ERP does not block a login. A display claim of control characters only is empty: a name fails, a division
// or position becomes null.
export const IdTokenClaimsSchema = z.object({
    sub: z.string().min(1).max(64).check(noControlCharacters("sub")),
    sid: z.string().min(1).max(64).check(noControlCharacters("sid")),
    email: z.string().min(1).max(100).check(noControlCharacters("email")),
    name: z.string().min(1).max(200).transform(stripControlCharacters).pipe(z.string().min(1)),
    erp_is_system: z.boolean().default(false),
    erp_division: z.string().min(1).max(100).transform((value) => stripControlCharacters(value) || null).nullish(),
    erp_position: z.string().min(1).max(100).transform((value) => stripControlCharacters(value) || null).nullish(),
    app_permissions: z.array(z.string().max(100)).max(200).default([]),
});
export type IdTokenClaimsDTO = z.input<typeof IdTokenClaimsSchema>;

export const BACKCHANNEL_LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout";

// OIDC Back-Channel Logout 1.0 §2.4: `events` names the logout event, `nonce` must not be present, and the
// token names `sid` or `sub`. `jti` feeds the replay guard.
export const LogoutTokenClaimsSchema = z.object({
    jti: z.string().min(1).max(256),
    iat: z.number(),
    exp: z.number(),
    sub: z.string().min(1).max(64).optional(),
    sid: z.string().min(1).max(64).optional(),
    nonce: z.undefined().optional(),
    events: z.record(z.string(), z.unknown()).refine((events) => BACKCHANNEL_LOGOUT_EVENT in events),
}).refine((claims) => claims.sid !== undefined || claims.sub !== undefined);
export type LogoutTokenClaimsDTO = z.input<typeof LogoutTokenClaimsSchema>;

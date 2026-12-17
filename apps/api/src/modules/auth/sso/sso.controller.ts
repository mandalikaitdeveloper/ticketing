import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { env } from "../../../config/env.js";
import { BadRequestError } from "../../../lib/errors.js";
import { getValidated } from "../../../lib/validator.js";
import { logActivityFor } from "../../../lib/activity-logger.js";
import { forEachChunk } from "../../../lib/chunk.js";
import { getDevice, refreshCookieOptions } from "../auth.shared.js";
import * as ssoService from "./sso.service.js";
import { RequestBackchannelLogoutSchema, RequestSsoCallbackQuerySchema } from "./sso.schema.js";
import type { RequestSsoLoginQueryDTO } from "./sso.schema.js";

// Own name per satellite app: two apps on one host never share the login cookie (ADR 0011 item 3).
export const LOGIN_COOKIE_NAME = "TICKETING-SSO-LOGIN";
const LOGOUT_LOG_CHUNK = 100;

// SameSite=Lax: the cookie must reach the top-level GET callback that comes from ERP (api.md → Cookies).
function loginCookieOptions(maxAge: number) {
    return { httpOnly: true, sameSite: "Lax" as const, path: "/api/auth/sso", maxAge, secure: env.isProduction };
}

/** Web error page. Without a `reason` the page shows its generic text. */
export const errorRedirect = (reason?: string): string =>
    `${env.WEB_APP_URL}/auth/sso-error${reason ? `?reason=${reason}` : ""}`;

export async function loginHandler(c: Context) {
    const { return_to } = getValidated<RequestSsoLoginQueryDTO>(c, "query");
    try {
        const { loginId, authorizationUrl } = await ssoService.beginLogin(return_to);
        setCookie(c, LOGIN_COOKIE_NAME, loginId, loginCookieOptions(ssoService.LOGIN_TTL_SEC));
        c.header("Cache-Control", "no-store");
        return c.redirect(authorizationUrl.href, 302);
    } catch (error) {
        if (error instanceof ssoService.SsoLoginFailure) {
            ssoService.logLoginFailure(error);
            return c.redirect(errorRedirect(error.reason), 302);
        }
        throw error;
    }
}

export async function callbackHandler(c: Context) {
    const loginId = getCookie(c, LOGIN_COOKIE_NAME);
    // Every callback response clears the login cookie: success, error, and a missing cookie (README AC5).
    deleteCookie(c, LOGIN_COOKIE_NAME, loginCookieOptions(0));
    c.header("Cache-Control", "no-store");

    const query = RequestSsoCallbackQuerySchema.safeParse(c.req.query());
    try {
        if (!query.success) throw new ssoService.SsoLoginFailure("invalid_request", "callback query rejected");
        const result = await ssoService.completeLogin({ loginId, ...query.data }, getDevice(c));
        setCookie(c, env.REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions(result.refreshTokenExpiresIn));
        await logActivityFor(result.session.email, "LOGIN", "User logged in via SSO");
        return c.redirect(new URL(result.returnTo, env.WEB_APP_URL).href, 302);
    } catch (error) {
        if (error instanceof ssoService.SsoLoginFailure) {
            ssoService.logLoginFailure(error);
            return c.redirect(errorRedirect(error.reason), 302);
        }
        throw error;
    }
}

// ERP posts the logout token as a form. The answer is an empty 200 that must not be cached (BCL 1.0 §2.8).
export async function backchannelLogoutHandler(c: Context) {
    c.header("Cache-Control", "no-store");
    const form = await c.req.parseBody().catch(() => ({}));
    const parsed = RequestBackchannelLogoutSchema.safeParse(form);
    if (!parsed.success) throw new BadRequestError("Invalid logout token", "invalid_request");
    const emails = await ssoService.endSessionsByLogoutToken(parsed.data.logout_token);
    // One user can hold many sessions: write the rows 100 at a time, not all at once (C05).
    await forEachChunk(emails, LOGOUT_LOG_CHUNK, (chunk) => Promise.all(chunk.map((email) => logActivityFor(email, "LOGOUT", "Session ended by ERP logout"))));
    return c.body(null, 200);
}

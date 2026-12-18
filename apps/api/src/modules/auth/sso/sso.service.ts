import { randomBytes } from "node:crypto";
import * as client from "openid-client";
import * as jose from "jose";
import { env } from "../../../config/env.js";
import { redisClient } from "../../../config/redis.js";
import prisma from "../../../config/prisma.js";
import { BadRequestError, ServiceUnavailableError } from "../../../lib/errors.js";
import { logger } from "../../../lib/logger.js";
import { forgetSessions } from "../../../lib/session-cache.js";
import { isValidPermissionKey } from "../../../lib/permissions.js";
import { startSession } from "../auth.service.js";
import { getOidcConfig, ProviderRequestError, verifyErpJwt } from "./sso.shared.js";
import { sanitizeReturnTo, statesMatch } from "./sso.utils.js";
import { IdTokenClaimsSchema, LogoutTokenClaimsSchema, SsoLoginIdSchema, SsoLoginRecordSchema } from "./sso.schema.js";
import type { DeviceMeta } from "../auth.schema.js";
import type { SsoErrorReasonDTO } from "./sso.schema.js";

export const LOGIN_TTL_SEC = 600;
const loginKey = (loginId: string): string => `sso:login:${loginId}`;

/** A callback that cannot start a session. The controller turns it into a redirect to the error page. */
export class SsoLoginFailure extends Error {
    constructor(readonly reason: SsoErrorReasonDTO, message: string) {
        super(message);
    }
}

/** Store the login record and build the ERP authorize URL (BR1). The login id goes into the TICKETING-SSO-LOGIN cookie. */
export async function beginLogin(returnTo: string | undefined) {
    const config = await getOidcConfig().catch(providerFailure);
    const loginId = randomBytes(32).toString("base64url");
    const verifier = client.randomPKCECodeVerifier();
    const state = client.randomState();
    const nonce = client.randomNonce();

    await redisClient.set(
        loginKey(loginId),
        JSON.stringify({ state, verifier, nonce, return_to: sanitizeReturnTo(returnTo, env.WEB_APP_URL) }),
        "EX",
        LOGIN_TTL_SEC,
    );
    const authorizationUrl = client.buildAuthorizationUrl(config, {
        redirect_uri: env.ERP_OIDC_REDIRECT_URI,
        scope: "openid email profile",
        code_challenge: await client.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
        state,
        nonce,
    });
    return { loginId, authorizationUrl };
}

type CallbackInput = { loginId: string | undefined; code?: string; state?: string; error?: string; iss?: string };

/**
 * Finish a login. The login record is read and deleted in one step (GETDEL), so a second callback fails (BR1).
 * Returns the refresh token and the path to redirect to; throws SsoLoginFailure for every other outcome.
 */
export async function completeLogin(input: CallbackInput, device: DeviceMeta) {
    const loginId = SsoLoginIdSchema.safeParse(input.loginId);
    const raw = loginId.success ? await redisClient.getdel(loginKey(loginId.data)) : null;
    const record = raw ? parseRecord(raw) : undefined;
    if (!record) throw new SsoLoginFailure("invalid_request", "login record missing, used, or expired");
    if (!input.state || !statesMatch(record.state, input.state)) {
        throw new SsoLoginFailure("invalid_request", "state mismatch");
    }
    if (input.error) {
        throw new SsoLoginFailure(input.error === "access_denied" ? "access_denied" : "invalid_request", `provider error ${input.error}`);
    }
    if (!input.code) throw new SsoLoginFailure("invalid_request", "no code");

    const config = await getOidcConfig().catch(providerFailure);
    const callbackUrl = new URL(env.ERP_OIDC_REDIRECT_URI);
    callbackUrl.searchParams.set("code", input.code);
    callbackUrl.searchParams.set("state", input.state);
    if (input.iss) callbackUrl.searchParams.set("iss", input.iss);

    let tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers;
    try {
        tokens = await client.authorizationCodeGrant(config, callbackUrl, {
            pkceCodeVerifier: record.verifier,
            expectedState: record.state,
            expectedNonce: record.nonce,
            idTokenExpected: true,
        });
    } catch (error) {
        throw new SsoLoginFailure(isProviderFailure(error) ? "provider_error" : "invalid_request", describe(error));
    }

    const idToken = tokens.id_token;
    if (!idToken) throw new SsoLoginFailure("invalid_request", "no ID token");
    try {
        await verifyErpJwt(idToken, config);
    } catch (error) {
        throw new SsoLoginFailure(isProviderFailure(error) ? "provider_error" : "invalid_request", describe(error));
    }
    const parsed = IdTokenClaimsSchema.safeParse(tokens.claims());
    if (!parsed.success) throw new SsoLoginFailure("invalid_request", "ID token claims rejected");
    const claims = parsed.data;

    // BR3: identity and permissions come from the ID token only. Keys outside the registry are dropped.
    const started = await startSession({
        sub: claims.sub,
        sid: claims.sid,
        email: claims.email,
        name: claims.name,
        is_system: claims.erp_is_system,
        division: claims.erp_division ?? null,
        position: claims.erp_position ?? null,
        permissions: claims.app_permissions.filter(isValidPermissionKey),
        id_token: idToken,
    }, device);
    return { ...started, returnTo: record.return_to };
}

function parseRecord(raw: string) {
    try {
        const parsed = SsoLoginRecordSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : undefined;
    } catch {
        return undefined;
    }
}

function providerFailure(error: unknown): never {
    throw new SsoLoginFailure("provider_error", describe(error));
}

/** Network errors, timeouts, and a 5xx from ERP are provider errors; every other failure is an invalid request. */
function isProviderFailure(error: unknown): boolean {
    if (error instanceof ProviderRequestError) return true;
    if (error instanceof client.ResponseBodyError) return error.status >= 500;
    if (error instanceof client.ClientError && error.cause instanceof Response) return error.cause.status >= 500;
    if (error instanceof jose.errors.JWKSTimeout) return true;
    return error instanceof Error && error.cause instanceof ProviderRequestError;
}

/** Log text only: never the token, the code, or the claims. */
function describe(error: unknown): string {
    const name = error instanceof Error ? error.name : "UnknownError";
    const code = error instanceof client.ClientError ? ` ${error.code}` : "";
    return `${name}${code}`;
}

export function logLoginFailure(failure: SsoLoginFailure): void {
    logger.warn("SSO login failed", { reason: failure.reason, detail: failure.message });
}

/**
 * The ERP end-session URL for "Keluar" (RP-Initiated Logout 1.0). The Ticketing session has ended already, so an ERP
 * that cannot be reached must not fail the logout. The fallback is the post-logout redirect URI: the web app detects
 * its path and shows the incomplete-logout page, because the ERP session can still be active.
 */
export async function buildEndSessionUrl(idToken: string): Promise<string> {
    try {
        const config = await getOidcConfig();
        return client.buildEndSessionUrl(config, {
            id_token_hint: idToken,
            post_logout_redirect_uri: env.ERP_POST_LOGOUT_REDIRECT_URI,
        }).href;
    } catch (error) {
        logger.warn("ERP end-session URL unavailable", { detail: describe(error) });
        return env.ERP_POST_LOGOUT_REDIRECT_URI;
    }
}

const jtiKey = (jti: string): string => `sso:logout-jti:${jti}`;

/**
 * Back-channel logout (BR4): verify the ERP logout token, refuse a replayed `jti`, then end every active session
 * of its `sid`, or of its `sub` when it has no `sid`. Returns the emails of the ended sessions for the activity log.
 */
export async function endSessionsByLogoutToken(logoutToken: string): Promise<string[]> {
    const config = await getOidcConfig().catch(() => {
        throw new ServiceUnavailableError("ERP unavailable", "SSO_PROVIDER_UNAVAILABLE");
    });
    let payload: Awaited<ReturnType<typeof verifyErpJwt>>;
    try {
        payload = await verifyErpJwt(logoutToken, config, ["exp", "iat", "jti"]);
    } catch (error) {
        if (isProviderFailure(error)) throw new ServiceUnavailableError("ERP unavailable", "SSO_PROVIDER_UNAVAILABLE");
        throw invalidLogoutToken(error);
    }
    const parsed = LogoutTokenClaimsSchema.safeParse(payload);
    if (!parsed.success) throw invalidLogoutToken(parsed.error);
    const claims = parsed.data;

    // The key lives until the token expires (plus a clock margin). SET NX: the first token wins, a replay fails.
    const ttl = Math.max(claims.exp - Math.floor(Date.now() / 1000), 1) + 60;
    if ((await redisClient.set(jtiKey(claims.jti), "1", "EX", ttl, "NX")) !== "OK") {
        throw invalidLogoutToken(new Error("jti replayed"));
    }

    const now = new Date();
    let ended: Array<{ id: string; email: string }>;
    try {
        ended = await prisma.$transaction(async (tx) => {
            const rows = await tx.ssoSession.updateManyAndReturn({
                where: { ended_at: null, ...(claims.sid ? { sid: claims.sid, ...(claims.sub ? { sub: claims.sub } : {}) } : { sub: claims.sub }) },
                // The ID token is only needed for the end-session hint, so it goes with the session (review L3).
                data: { ended_at: now, end_reason: "BACKCHANNEL", id_token: "" },
                select: { id: true, email: true },
            });
            await tx.refreshToken.updateMany({ where: { session_id: { in: rows.map((row) => row.id) }, revoked_at: null }, data: { revoked_at: now } });
            return rows;
        });
    } catch (error) {
        // Nothing ended: release the jti so that ERP can resend the same token (review M2).
        await redisClient.del(jtiKey(claims.jti));
        throw error;
    }
    await forgetSessions(ended.map((row) => row.id));
    return ended.map((row) => row.email);
}

function invalidLogoutToken(cause: unknown): BadRequestError {
    logger.warn("Back-channel logout token rejected", { detail: describe(cause) });
    return new BadRequestError("Invalid logout token", "invalid_request");
}

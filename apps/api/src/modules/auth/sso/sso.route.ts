import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { env } from "../../../config/env.js";
import { rateLimiter, clientIp } from "../../../middleware/rate.limit.js";
import { validate } from "../../../lib/validator.js";
import { RequestSsoLoginQuerySchema } from "./sso.schema.js";
import { AppError, PayloadTooLargeError } from "../../../lib/errors.js";
import { loginHandler, callbackHandler, backchannelLogoutHandler, errorRedirect } from "./sso.controller.js";

const ssoRoute = new Hono();

// S01: protocol endpoints. The `state` and the login cookie are the authority; there is no actor yet.
// S15: one bucket per client address (ADR 0026). Login and callback read their limit from env (auth BR15);
// the back-channel logout is server-to-server and keeps 30 per 60 s with a 300 s block.
const ipLimit = (namespace: string, limit = { max: 30, windowSec: 60, blockSec: 300 }) =>
    rateLimiter({ namespace, maxRequests: limit.max, interval: limit.windowSec, temporaryBlockDuration: limit.blockSec, enableBlocking: env.isProduction, identify: clientIp });
const navigationLimits = () => ({ max: env.SSO_RATE_LIMIT_MAX, windowSec: env.SSO_RATE_LIMIT_WINDOW_SEC, blockSec: env.SSO_RATE_LIMIT_BLOCK_SEC });

// C8: login and callback are browser navigations. A 429 redirects to the web error page, never a JSON envelope.
// The limiter sets `Retry-After` before it throws; the redirect keeps that header.
const navigationLimit = (namespace: string): MiddlewareHandler => {
    const limit = ipLimit(namespace, navigationLimits());
    return async (c, next) => {
        // The `try` covers the limiter only: a 429 from a later handler keeps its normal answer.
        try {
            await limit(c, async () => {});
        } catch (error) {
            if (error instanceof AppError && error.statusCode === 429) return c.redirect(errorRedirect(), 302);
            throw error;
        }
        await next();
    };
};

ssoRoute.get("/login", navigationLimit("sso-login"), validate("query", RequestSsoLoginQuerySchema), loginHandler);
ssoRoute.get("/callback", navigationLimit("sso-callback"), callbackHandler);
ssoRoute.post(
    "/backchannel-logout",
    ipLimit("sso-backchannel"),
    bodyLimit({ maxSize: 16 * 1024, onError: () => { throw new PayloadTooLargeError("Logout request body exceeds 16 KiB"); } }),
    backchannelLogoutHandler,
);

export default ssoRoute;

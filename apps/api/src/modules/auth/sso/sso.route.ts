import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { env } from "../../../config/env.js";
import { rateLimiter, clientIp } from "../../../middleware/rate.limit.js";
import { validate } from "../../../lib/validator.js";
import { RequestSsoLoginQuerySchema } from "./sso.schema.js";
import { PayloadTooLargeError } from "../../../lib/errors.js";
import { loginHandler, callbackHandler, backchannelLogoutHandler } from "./sso.controller.js";

const ssoRoute = new Hono();

// S01: protocol endpoints. The `state` and the login cookie are the authority; there is no actor yet.
// S15: one bucket per IP.
const ipLimit = (namespace: string) =>
    rateLimiter({ namespace, maxRequests: 30, interval: 60, temporaryBlockDuration: 300, enableBlocking: env.isProduction, identify: clientIp });

ssoRoute.get("/login", ipLimit("sso-login"), validate("query", RequestSsoLoginQuerySchema), loginHandler);
ssoRoute.get("/callback", ipLimit("sso-callback"), callbackHandler);
ssoRoute.post(
    "/backchannel-logout",
    ipLimit("sso-backchannel"),
    bodyLimit({ maxSize: 16 * 1024, onError: () => { throw new PayloadTooLargeError("Logout request body exceeds 16 KiB"); } }),
    backchannelLogoutHandler,
);

export default ssoRoute;

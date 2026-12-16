import { Hono } from "hono";
import { env } from "../../config/env.js";
import { originGuard } from "../../middleware/origin.js";
import { rateLimiter, clientIp } from "../../middleware/rate.limit.js";
import ssoRoute from "./sso/sso.route.js";
import { validate } from "../../lib/validator.js";
import { RequestRefreshSchema } from "./auth.schema.js";
import {
    refreshHandler,
    logoutHandler,
} from "./auth.controller.js";

const authRoute = new Hono();

// S15: one bucket per IP and one per session (the session is the account-level key; Ticketing has no account).
const refreshIpLimit = rateLimiter({ namespace: "auth-refresh-ip", maxRequests: 120, interval: 60, temporaryBlockDuration: 120, enableBlocking: env.isProduction, identify: clientIp });
const refreshSessionLimit = rateLimiter({ namespace: "auth-refresh", maxRequests: 60, interval: 60, temporaryBlockDuration: 120, enableBlocking: env.isProduction });

authRoute.post('/refresh',  refreshIpLimit, refreshSessionLimit, originGuard, validate('json', RequestRefreshSchema), refreshHandler);
authRoute.post('/logout',   originGuard, validate('json', RequestRefreshSchema),             logoutHandler);

authRoute.route("/sso", ssoRoute);

export default authRoute;

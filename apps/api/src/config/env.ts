import { cleanEnv, str, port, url, num, makeValidator } from "envalid";
import { parseTrustedProxies } from "../lib/trusted-proxies.js";

// A whole number of at least 1, for retention windows that must never purge fresh data and for TTLs in whole seconds.
const positiveInt = makeValidator<number>((input) => {
    const value = Number(input);
    if (!Number.isInteger(value) || value < 1) throw new Error("must be a whole number of at least 1");
    return value;
});

// A whole number of at least 0, for a Redis database index. `num()` would accept "-1", "1.5", and "0 # comment".
const nonNegativeInt = makeValidator<number>((input) => {
    const value = Number(input);
    if (input.trim() === "" || !Number.isInteger(value) || value < 0) throw new Error("must be a whole number of at least 0");
    return value;
});

// The lifetime of a presigned storage link: whole seconds from 60 to 600 (A16). The Bun default of 24 hours never reaches the code.
const presignedTtlSec = makeValidator<number>((input) => {
    const value = Number(input);
    if (input.trim() === "" || !Number.isInteger(value) || value < 60 || value > 600) {
        throw new Error("must be a whole number of seconds from 60 to 600");
    }
    return value;
});

// A string that is not empty, for secrets that must be set in production.
const requiredStr = makeValidator<string>((input) => {
    if (typeof input !== "string" || input.trim() === "") throw new Error("must not be empty");
    return input;
});

// An empty value (no test clock) or an ISO 8601 instant with an offset or `Z`. A time without an offset depends on the host zone (ADR 0021).
// The parser moves an impossible calendar date to another one (2027-02-30 becomes 2 March), so each part is checked by hand.
const INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-](\d{2}):(\d{2}))$/i;
const optionalInstant = makeValidator<string>((input) => {
    const text = input.trim();
    if (text === "") return "";
    const fail = () => new Error("must be empty or an ISO 8601 instant with an offset, for example 2027-01-11T10:00:00+07:00");
    const parts = INSTANT.exec(text);
    if (parts === null) throw fail();
    const [year, month, day, hour, minute, second, offsetHour, offsetMinute] = parts.slice(1).map((part) => (part === undefined ? 0 : Number(part)));
    const calendar = new Date(Date.UTC(year!, month! - 1, day!));
    const dayExists = calendar.getUTCFullYear() === year && calendar.getUTCMonth() === month! - 1 && calendar.getUTCDate() === day;
    if (!dayExists || hour! > 23 || minute! > 59 || second! > 59 || offsetHour! > 23 || offsetMinute! > 59 || Number.isNaN(Date.parse(text))) throw fail();
    return text;
});

const _env = cleanEnv(process.env, {
    // No default (auth BR11): a missing value stops the start, so the origin guard and CORS never fall back to development.
    NODE_ENV: str({ choices: ["development", "test", "production"] }),
    APP_NAME: str({ default: "Ticketing" }),
    BASE_URL: url({ default: "http://localhost" }),
    PORT: port({ default: 4000 }),
    HOSTNAME: str({ default: "127.0.0.1" }),
    COOKIE_DOMAIN: str({ default: "" }),

    // The kind of server (ADR 0021 decision 4). `devDefault` applies outside the production mode only, so a production-mode
    // server without a value does not start. Only the stage `test` or `local` may run with a test clock.
    DEPLOYMENT_STAGE: str({ choices: ["local", "test", "production"], devDefault: "local" }),
    // The business clock start (BR22). Empty: the real time. Read once by `src/lib/clock.ts`.
    TEST_CLOCK_AT: optionalInstant({ default: "" }),

    // Database
    DATABASE_URL: url(),

    // Log
    LOG_LEVEL: str({
        choices: ["error", "warn", "info", "http", "verbose", "debug", "silly"],
        default: "info",
    }),

    // Redis
    REDIS_HOST: str({ default: "127.0.0.1" }),
    REDIS_PORT: port({ default: 6379 }),
    REDIS_PASSWORD: str({ default: "" }),
    // No default: a missing index must stop the start, never fall back to 0 (ADR 0011 item 9).
    REDIS_DB: nonNegativeInt(),

    // Object storage (ADR 0014 decision 2). No default for the first five: a missing value must stop the start (S04).
    // `requiredStr` refuses an empty value too. Tests use the fake storage and dummy values, never a real bucket (N6).
    S3_ENDPOINT: url(),
    S3_REGION: requiredStr(),
    S3_BUCKET: requiredStr(),
    S3_ACCESS_KEY_ID: requiredStr(),
    S3_SECRET_ACCESS_KEY: requiredStr(),
    S3_PRESIGNED_TTL_SEC: presignedTtlSec({ default: 300 }),

    // Auth
    PASETO_LOCAL_KEY: str(),
    // Whole seconds: they reach PASETO `exp` and Redis `EX`, and Redis refuses a fraction (S25).
    ACCESS_TOKEN_TTL_SEC: positiveInt({ default: 900 }),
    REFRESH_TOKEN_TTL_SEC: positiveInt({ default: 2592000 }),
    REFRESH_COOKIE_NAME: str({ default: "TICKETING-REFRESH-TOKEN" }),
    // Days a refresh token row stays after its expires_at before the cleanup job deletes it (#341).
    REFRESH_TOKEN_RETENTION_DAYS: positiveInt({ default: 30 }),

    // SSO client of ERP-FLAMBOYAN (docs/modules/auth/flow.md → Configuration)
    ERP_OIDC_ISSUER: url({ default: "http://localhost:3000/api/oidc" }),
    ERP_OIDC_CLIENT_ID: str({ default: "ticketing" }),
    // Required outside development and test; the fixed default never reaches production.
    ERP_OIDC_CLIENT_SECRET: requiredStr({ devDefault: "dev-only-sso-secret" }),
    ERP_OIDC_REDIRECT_URI: url({ default: "http://localhost:4000/api/auth/sso/callback" }),
    ERP_POST_LOGOUT_REDIRECT_URI: url({ default: "http://localhost:4001/auth/signed-out" }),
    ERP_WEB_URL: url({ default: "http://localhost:3001" }),
    WEB_APP_URL: url({ default: "http://localhost:4001" }),
    SSO_SESSION_MAX_AGE_SEC: positiveInt({ default: 43200 }),

    // CORS
    CORS_ORIGINS: str({ default: "http://localhost:4001" }),
    CORS_METHODS: str({ default: "GET,POST,PUT,DELETE,PATCH" }),
    CORS_ALLOWED_HEADERS: str({ default: "Content-Type,Authorization" }),
    CORS_EXPOSED_HEADERS: str({ default: "Content-Length" }),
    CORS_MAX_AGE: num({ default: 86400 }),

    // Postman
    POSTMAN_API_KEY: str({ default: "" }),
    POSTMAN_COLLECTION_UID: str({ default: "" }),

    // Integration API (server-to-server): batas request per client per menit.
    INTEGRATION_RATE_LIMIT_PER_MIN: num({ default: 600 }),

    // Reverse proxy (ADR 0026): presets (loopback, linklocal, uniquelocal) and CIDR ranges whose X-Forwarded-For the API trusts.
    // Empty: the API trusts no header and uses the peer address. A bad entry stops the start (checked below).
    TRUSTED_PROXIES: str({ default: "" }),

    // IP limit of GET /api/auth/sso/login and /callback (auth BR15): requests per window per client address, and the block after it.
    SSO_RATE_LIMIT_MAX: positiveInt({ default: 120 }),
    SSO_RATE_LIMIT_WINDOW_SEC: positiveInt({ default: 60 }),
    SSO_RATE_LIMIT_BLOCK_SEC: positiveInt({ default: 60 }),
});

// The API and the worker both import this file, so a bad list stops both. The message names the entry.
parseTrustedProxies(_env.TRUSTED_PROXIES);

// Production talks to ERP and the browser over https only (docs/modules/auth/flow.md → Configuration).
if (_env.NODE_ENV === "production") {
    const urlVars = ["ERP_OIDC_ISSUER", "ERP_OIDC_REDIRECT_URI", "ERP_POST_LOGOUT_REDIRECT_URI", "ERP_WEB_URL", "WEB_APP_URL"] as const;
    // The storage endpoint too: a presigned link holds its signature in the query string (ADR 0014).
    const insecure = [...urlVars, "S3_ENDPOINT" as const].filter((name) => new URL(_env[name]).protocol !== "https:");
    if (insecure.length > 0) {
        throw new Error(`${insecure.join(", ")} must use https in production`);
    }
}

// A test clock on a production server shifts every deadline (AB6). The API and the worker both import this file.
if (_env.TEST_CLOCK_AT !== "" && _env.DEPLOYMENT_STAGE === "production") {
    throw new Error("TEST_CLOCK_AT must be empty when DEPLOYMENT_STAGE is production");
}

if (_env.INTEGRATION_RATE_LIMIT_PER_MIN <= 0) {
    throw new Error("INTEGRATION_RATE_LIMIT_PER_MIN must be positive");
}

if (!/^[0-9a-fA-F]{64}$/.test(_env.PASETO_LOCAL_KEY)) {
    throw new Error("PASETO_LOCAL_KEY must be exactly 32 bytes encoded as 64 hexadecimal characters");
}

const split = (s: string) =>
    s
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);

export const corsConfig = {
    origins: split(_env.CORS_ORIGINS),
    methods: split(_env.CORS_METHODS),
    allowedHeaders: split(_env.CORS_ALLOWED_HEADERS),
    exposedHeaders: split(_env.CORS_EXPOSED_HEADERS),
    maxAge: _env.CORS_MAX_AGE,
};

export const env = {
    ..._env,
    isDevelopment: _env.NODE_ENV === "development",
    isProduction: _env.NODE_ENV === "production",
    isTest: _env.NODE_ENV === "test",
};

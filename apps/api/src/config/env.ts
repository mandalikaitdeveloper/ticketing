import { cleanEnv, str, port, url, num, bool, makeValidator } from "envalid";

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

// A string that is not empty, for secrets that must be set in production.
const requiredStr = makeValidator<string>((input) => {
    if (typeof input !== "string" || input.trim() === "") throw new Error("must not be empty");
    return input;
});

const _env = cleanEnv(process.env, {
    NODE_ENV: str({ choices: ["development", "test", "production"], default: "development" }),
    APP_NAME: str({ default: "Ticketing" }),
    BASE_URL: url({ default: "http://localhost" }),
    PORT: port({ default: 4000 }),
    HOSTNAME: str({ default: "127.0.0.1" }),
    COOKIE_DOMAIN: str({ default: "" }),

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
});

// Production talks to ERP and the browser over https only (docs/modules/auth/flow.md → Configuration).
if (_env.NODE_ENV === "production") {
    const urlVars = ["ERP_OIDC_ISSUER", "ERP_OIDC_REDIRECT_URI", "ERP_POST_LOGOUT_REDIRECT_URI", "ERP_WEB_URL", "WEB_APP_URL"] as const;
    const insecure = urlVars.filter((name) => new URL(_env[name]).protocol !== "https:");
    if (insecure.length > 0) {
        throw new Error(`${insecure.join(", ")} must use https in production`);
    }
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

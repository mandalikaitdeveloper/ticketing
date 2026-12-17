import { beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";

// Auth BR11, AC7 (second sentence): in production the origin guard and CORS run. The suite runs with NODE_ENV=test, where
// `origin.ts` returns at once, so these cases run in a child process with NODE_ENV=production and the https values (L177).
// The child asks the real app (`app.ts`, the real `originGuard` and `cors`) for `POST /api/auth/logout`: the guard runs before the body check.
const apiRoot = join(import.meta.dir, "../../..");
const appModule = join(import.meta.dir, "../../app.ts");

const ALLOWED = "https://app.example";
const UNKNOWN = "https://evil.example";
const PRODUCTION_ENV = {
    NODE_ENV: "production", DEPLOYMENT_STAGE: "production", PASETO_LOCAL_KEY: "0".repeat(64), ERP_OIDC_CLIENT_SECRET: "dummy-secret",
    // The app middleware talks to Redis (rate limit), so the child uses the test database and the isolated test Redis of this run.
    DATABASE_URL: process.env.DATABASE_URL ?? "", REDIS_HOST: process.env.REDIS_HOST ?? "127.0.0.1",
    REDIS_PORT: process.env.REDIS_PORT ?? "6379", REDIS_DB: process.env.REDIS_DB ?? "",
    ERP_OIDC_ISSUER: "https://erp.example/api/oidc", ERP_OIDC_REDIRECT_URI: "https://api.example/api/auth/sso/callback",
    ERP_POST_LOGOUT_REDIRECT_URI: "https://app.example/auth/signed-out", ERP_WEB_URL: "https://erp.example", WEB_APP_URL: ALLOWED,
    S3_ENDPOINT: "https://s3.example", S3_REGION: "us-east-1", S3_BUCKET: "ticketing-attachments-test",
    S3_ACCESS_KEY_ID: "dummy-access-key", S3_SECRET_ACCESS_KEY: "dummy-secret-key",
    CORS_ORIGINS: ALLOWED,
};

type Answer = { status: number; body: string; allowOrigin: string | null; allowCredentials: string | null };

const SCRIPT = `
const { default: app } = await import(${JSON.stringify(appModule)});
const ask = async (init, path = "/api/auth/logout") => {
    const res = await app.request(path, init);
    const text = await res.text();
    return { status: res.status, body: text, allowOrigin: res.headers.get("Access-Control-Allow-Origin"), allowCredentials: res.headers.get("Access-Control-Allow-Credentials") };
};
const post = (origin) => ask({ method: "POST", headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) }, body: "{}" });
const preflight = (origin) => ask({ method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Method": "POST" } });
const refresh = (origin) => ask({ method: "POST", headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) }, body: "{}" }, "/api/auth/refresh");
console.log(JSON.stringify({
    refreshUnknown: await refresh(${JSON.stringify(UNKNOWN)}),
    refreshNoOrigin: await refresh(null),
    refreshAllowed: await refresh(${JSON.stringify(ALLOWED)}),
    noOrigin: await post(null),
    unknown: await post(${JSON.stringify(UNKNOWN)}),
    allowed: await post(${JSON.stringify(ALLOWED)}),
    preflightAllowed: await preflight(${JSON.stringify(ALLOWED)}),
    preflightUnknown: await preflight(${JSON.stringify(UNKNOWN)}),
}));
process.exit(0);
`;

let answers: Record<
    "noOrigin" | "unknown" | "allowed" | "preflightAllowed" | "preflightUnknown" | "refreshUnknown" | "refreshNoOrigin" | "refreshAllowed", Answer
>;

beforeAll(async () => {
    // cwd is `apps/api` (L177): a stray `.env` of another folder never applies. `env` is clean, so no inherited variable hides a value.
    const proc = Bun.spawn([process.execPath, "-e", SCRIPT], { cwd: apiRoot, env: PRODUCTION_ENV, stdout: "pipe", stderr: "pipe" });
    // A stuck child must not outlive the test and keep a Redis connection: kill it after 45 s.
    const timer = setTimeout(() => proc.kill(), 45_000);
    const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]).finally(() => clearTimeout(timer));
    const code = await proc.exited;
    if (code !== 0) throw new Error(`child failed (${code}): ${err}`);
    answers = JSON.parse(out.trim().split("\n").pop() ?? "");
}, 60_000);

describe("originGuard and CORS with NODE_ENV=production (auth BR11, AC7)", () => {
    test("a request without an Origin header gets 403 for the missing header, not for an unlisted one", () => {
        expect(answers.noOrigin.status).toBe(403);
        expect(answers.noOrigin.body).toContain("Origin header required");
    });

    test("an unknown Origin gets 403 and no CORS allow header", () => {
        expect(answers.unknown.status).toBe(403);
        expect(answers.unknown.body).toContain("Origin not allowed");
        expect(answers.unknown.allowOrigin).toBeNull();
    });

    test("a listed Origin passes the guard and gets the CORS allow headers", () => {
        // The body is `{}`, so the handler answers 4xx for its own reason; the guard answer is the only 403 here.
        expect(answers.allowed.status).not.toBe(403);
        expect(answers.allowed.allowOrigin).toBe(ALLOWED);
        expect(answers.allowed.allowCredentials).toBe("true");
    });

    test("AC7: a refresh with a foreign Origin gets 403 and no CORS allow header; with no Origin it gets 403; a listed Origin passes the guard", () => {
        expect(answers.refreshUnknown.status).toBe(403);
        expect(answers.refreshUnknown.body).toContain("Origin not allowed");
        expect(answers.refreshUnknown.allowOrigin).toBeNull();
        expect(answers.refreshNoOrigin.status).toBe(403);
        expect(answers.refreshNoOrigin.body).toContain("Origin header required");
        // The guard answer is the only 403 here: with no refresh cookie the handler answers its own 401.
        expect(answers.refreshAllowed.status).not.toBe(403);
        expect(answers.refreshAllowed.allowOrigin).toBe(ALLOWED);
    });

    test("the CORS preflight of a listed Origin is allowed and of an unknown Origin is not", () => {
        expect(answers.preflightAllowed.allowOrigin).toBe(ALLOWED);
        expect(answers.preflightAllowed.allowCredentials).toBe("true");
        expect(answers.preflightUnknown.allowOrigin).toBeNull();
    });
});

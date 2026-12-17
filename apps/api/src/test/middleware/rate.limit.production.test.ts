import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { redisClient } from "../../config/redis.js";

// ticket AC56 (BR31) and reply AC41 (BR23): in production the real `app.ts` limits one identity to 100 requests in 15 seconds, and the
// 101st request gets 429. The suite runs with NODE_ENV=test, where the limiter returns at once, so the case runs in a child process with
// NODE_ENV=production (L177). The limiter runs before the session check: the requests carry no token and share the bucket of the IP.
const apiRoot = join(import.meta.dir, "../../..");
const appModule = join(import.meta.dir, "../../app.ts");
const ALLOWED = "https://app.example";
const PRODUCTION_ENV = {
    NODE_ENV: "production", DEPLOYMENT_STAGE: "production", PASETO_LOCAL_KEY: "0".repeat(64), ERP_OIDC_CLIENT_SECRET: "dummy-secret",
    DATABASE_URL: process.env.DATABASE_URL ?? "", REDIS_HOST: process.env.REDIS_HOST ?? "127.0.0.1",
    REDIS_PORT: process.env.REDIS_PORT ?? "6379", REDIS_DB: process.env.REDIS_DB ?? "",
    ERP_OIDC_ISSUER: "https://erp.example/api/oidc", ERP_OIDC_REDIRECT_URI: "https://api.example/api/auth/sso/callback",
    ERP_POST_LOGOUT_REDIRECT_URI: "https://app.example/auth/signed-out", ERP_WEB_URL: "https://erp.example", WEB_APP_URL: ALLOWED,
    S3_ENDPOINT: "https://s3.example", S3_REGION: "us-east-1", S3_BUCKET: "ticketing-attachments-test",
    S3_ACCESS_KEY_ID: "dummy-access-key", S3_SECRET_ACCESS_KEY: "dummy-secret-key",
    CORS_ORIGINS: ALLOWED,
};

type Run = { statuses: number[]; last: { status: number; code: string | null; retryAfter: string | null } };

/** Send `count` requests to one route of the real app, one after another, and report each status and the last answer. */
async function run(method: string, path: string, count: number): Promise<Run> {
    const script = `
const { default: app } = await import(${JSON.stringify(appModule)});
const statuses = [];
let last = null;
for (let n = 0; n < ${count}; n++) {
    const res = await app.request(${JSON.stringify(path)}, { method: ${JSON.stringify(method)}, headers: { Origin: ${JSON.stringify(ALLOWED)} } });
    const text = await res.text();
    statuses.push(res.status);
    last = { status: res.status, code: (() => { try { return JSON.parse(text).code ?? null; } catch { return null; } })(), retryAfter: res.headers.get("Retry-After") };
}
console.log(JSON.stringify({ statuses, last }));
process.exit(0);
`;
    const proc = Bun.spawn([process.execPath, "-e", script], { cwd: apiRoot, env: PRODUCTION_ENV, stdout: "pipe", stderr: "pipe" });
    // A stuck child must not outlive the test and keep a Redis connection: kill it after 45 s.
    const timer = setTimeout(() => proc.kill(), 45_000);
    const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]).finally(() => clearTimeout(timer));
    const code = await proc.exited;
    if (code !== 0) throw new Error(`child failed (${code}): ${err}`);
    return JSON.parse(out.trim().split("\n").pop() ?? "");
}

// The child uses the isolated test Redis of this run. The preload flushes Redis only once per run, so another file can leave requests
// in the same IP bucket (origin.production.test.ts sends 12). Delete the bucket and the temporary block before and after each case.
async function clearGlobalLimiter(): Promise<void> {
    const keys = await redisClient.keys("ratelimit:*:global:*");
    if (keys.length) await redisClient.del(...keys);
}
beforeEach(clearGlobalLimiter);
afterEach(clearGlobalLimiter);

describe("the production limiter in front of the ticket routes (AC56, AC41)", () => {
    test("ticket AC56: 100 requests to the ticket routes pass the limiter and the 101st gets 429 RATE_LIMIT_EXCEEDED", async () => {
        const result = await run("GET", "/api/app/tickets", 101);

        expect(result.statuses.slice(0, 100).every((status) => status === 401)).toBe(true);
        expect(result.last).toEqual({ status: 429, code: "RATE_LIMIT_EXCEEDED", retryAfter: "15" });
    }, 60_000);

    test("reply AC41: 100 reply posts pass the limiter and the 101st gets 429", async () => {
        const result = await run("POST", "/api/app/tickets/1/replies", 101);

        expect(result.statuses.slice(0, 100).every((status) => status !== 429)).toBe(true);
        expect(result.last.status).toBe(429);
        expect(result.last.code).toBe("RATE_LIMIT_EXCEEDED");
    }, 60_000);
});

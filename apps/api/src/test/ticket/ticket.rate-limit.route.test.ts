import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import prisma from "../../config/prisma.js";
import { fileStart } from "../helpers/scope.js";
const FILE_START = fileStart();
import { env } from "../../config/env.js";
import { redisClient } from "../../config/redis.js";
import { AppError } from "../../lib/errors.js";
import { rateLimiter } from "../../middleware/rate.limit.js";
import appRoutes from "../../modules/application/app.routes.js";
import { createSessionToken } from "../helpers/session.js";
import { installFakeStorage, type FakeStorage } from "../helpers/fake-storage.js";
import { cleanupTickets, createBody, createPerson, insertTicket, multipartBody, presetKeys, seedCategory, type TestPerson } from "./ticket.fixture.js";

// ticket AC56 (BR31) and reply AC41 (BR23): the ticket routes and the reply route sit behind the global limiter, one bucket for each account.
// `app.ts` mounts `rateLimiter` with 100 requests in 15 seconds in production and skips it under NODE_ENV=test. This file mounts the same
// limiter, with a low limit, in front of the real routes (the pattern of the other 429 tests), and sets NODE_ENV=production for each run.
const PREFIX = "trl-";
const BASE = "/api/app/tickets";
const LIMIT = 3;

let rina: TestPerson;
let dani: TestPerson;
const tokens = {} as Record<"rina" | "dani", string>;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;
const namespaces: string[] = [];

/** The real application routes behind a limiter of `LIMIT` requests (one namespace for each test, so no test sees another). */
function limitedApp() {
    const namespace = `test-limit-${crypto.randomUUID()}`;
    namespaces.push(namespace);
    const limited = new Hono();
    limited.onError((error, c) => c.json({ code: error instanceof AppError ? error.code : "ERROR" }, error instanceof AppError && error.statusCode === 429 ? 429 : 500));
    limited.use("*", rateLimiter({ namespace, maxRequests: LIMIT, interval: 60, temporaryBlockDuration: 60 }));
    limited.route("/api/app", appRoutes);
    return limited;
}

async function inProduction<T>(work: () => Promise<T>): Promise<T> {
    const previous = env.NODE_ENV;
    env.NODE_ENV = "production";
    try { return await work(); } finally { env.NODE_ENV = previous; }
}

beforeAll(async () => {
    rina = await createPerson(PREFIX, "rina", { name: "Rina" });
    dani = await createPerson(PREFIX, "dani", { name: "Dani" });
    tokens.rina = (await createSessionToken({ sub: rina.sub, email: `${PREFIX}rina@test.local`, permissions: presetKeys({ requester: true }) })).accessToken;
    tokens.dani = (await createSessionToken({ sub: dani.sub, email: `${PREFIX}dani@test.local`, permissions: presetKeys({ requester: true }) })).accessToken;
});
beforeEach(async () => {
    fake = installFakeStorage();
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    for (const namespace of namespaces.splice(0)) {
        const keys = await redisClient.keys(`ratelimit:*:${namespace}:*`);
        if (keys.length) await redisClient.del(...keys);
    }
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: PREFIX } } });
    await prisma.ticketReply.deleteMany({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });
    await prisma.ticketChange.deleteMany({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });
    await prisma.notification.deleteMany({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });
    await prisma.ticket.deleteMany({ where: { requester: { sub: { startsWith: PREFIX } } } });
});
afterAll(async () => {
    await cleanupTickets(PREFIX);
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

describe("the global limiter in front of the ticket routes (ticket AC56, BR31)", () => {
    test("AC56: the request after the limit gets 429 RATE_LIMIT_EXCEEDED with Retry-After; another account still gets 200", async () => {
        const limited = limitedApp();
        const get = (token: string) => limited.request(BASE, { headers: { Authorization: `Bearer ${token}` } });

        await inProduction(async () => {
            for (let n = 0; n < LIMIT; n++) expect((await get(tokens.rina)).status).toBe(200);
            const refused = await get(tokens.rina);
            expect(refused.status).toBe(429);
            expect(await refused.json()).toEqual({ code: "RATE_LIMIT_EXCEEDED" });
            expect(refused.headers.get("retry-after")).toBe("60");
            // S2 adds no other quota: the bucket is one for each account, so Rina does not block Dani.
            expect((await get(tokens.dani)).status).toBe(200);
        });
    });

    test("AC56: the create route (POST) counts in the same bucket and answers 429 after the limit, with no ticket created", async () => {
        const limited = limitedApp();
        const create = () => limited.request(BASE, {
            method: "POST", headers: { Authorization: `Bearer ${tokens.rina}` }, body: multipartBody(createBody(category.id)),
        });

        await inProduction(async () => {
            for (let n = 0; n < LIMIT; n++) expect((await create()).status).toBe(201);
            expect((await create()).status).toBe(429);
        });
        expect(await prisma.ticket.count({ where: { requester: { sub: rina.sub } } })).toBe(LIMIT);
    });
});

describe("the global limiter in front of the reply route (reply AC41, BR23)", () => {
    test("AC41: the reply post after the limit gets 429 and writes no reply", async () => {
        const limited = limitedApp();
        const ticket = await insertTicket(rina, category);
        const reply = (version: number) => limited.request(`${BASE}/${ticket.number}/replies`, {
            method: "POST", headers: { Authorization: `Bearer ${tokens.rina}` },
            body: multipartBody({ body: "Masih mati", version, idempotency_key: crypto.randomUUID() }),
        });

        await inProduction(async () => {
            for (let n = 0; n < LIMIT; n++) expect((await reply(1 + n)).status).toBe(201);
            expect((await reply(1 + LIMIT)).status).toBe(429);
        });
        expect(await prisma.ticketReply.count({ where: { ticket_number: ticket.number } })).toBe(LIMIT);
    });
});

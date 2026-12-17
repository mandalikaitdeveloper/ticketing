import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import app from "../../../app.js";
import { env } from "../../../config/env.js";
import prisma from "../../../config/prisma.js";
import { redisClient } from "../../../config/redis.js";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { PERMISSIONS } from "../../../lib/permissions.js";
import appRoutes from "../../../modules/application/app.routes.js";
import {
    ResponseTicketDashboardFirstResponseSchema, ResponseTicketDashboardLateSchema, ResponseTicketDashboardWorkloadSchema,
} from "../../../modules/application/ticket/dashboard/dashboard.schema.js";
import { ResponseTicketSchema } from "../../../modules/application/ticket/ticket.schema.js";
import { rateLimiter } from "../../../middleware/rate.limit.js";
import { AppError } from "../../../lib/errors.js";
import { createSessionToken } from "../../helpers/session.js";
import { cleanupTickets, insertTicket } from "../ticket.fixture.js";
import { insertAssigned, seedCast, ticketNumber, type Cast } from "./dashboard.fixture.js";

// S12 T12: the routes and gates of the three dashboard reads (AC1 to AC3, AC20, AC21, AC24, AB1 to AB4). Prefix `dtr-`.
const PREFIX = "dtr-";
const BASE = "/api/app/tickets/dashboard";
const P = PERMISSIONS.ticketing;
const ENDPOINTS = ["late", "workload", "first-response"] as const;
const SCHEMAS = {
    late: ResponseTicketDashboardLateSchema,
    workload: ResponseTicketDashboardWorkloadSchema,
    "first-response": ResponseTicketDashboardFirstResponseSchema,
};

type Who = "admin" | "z" | "zstaff" | "rina" | "staff" | "eka" | "both" | "exact";
const tokens = {} as Record<Who, string>;
let cast: Cast;

const get = (path: string, token?: string) => app.request(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const dataOf = async (res: Response) => (await res.json()).data as Record<string, unknown>;
const HOUR = 3_600_000;

beforeAll(async () => {
    const make = async (who: Who, options: Omit<NonNullable<Parameters<typeof createSessionToken>[0]>, "sub" | "email">) => {
        tokens[who] = (await createSessionToken({ sub: `${PREFIX}${who}-sub`, email: `${PREFIX}${who}@test.local`, ...options })).accessToken;
    };
    await make("admin", { permissions: [...PRESET_IT_ADMIN] });
    await make("z", { is_system: true, permissions: [] });
    // `is_system` bypasses `requirePerm` for a non-actor key, so no role check stops this one (rbac BR8).
    await make("zstaff", { is_system: true, permissions: [...PRESET_IT_STAFF] });
    await make("rina", { permissions: [...PRESET_REQUESTER] });
    await make("staff", { permissions: [...PRESET_IT_STAFF] });
    await make("eka", { permissions: [...PRESET_REQUESTER, ...PRESET_IT_STAFF] });
    // An IT Admin who also holds the IT Staff keys reads: the keys are a union (rbac BR1).
    await make("both", { permissions: [...PRESET_IT_ADMIN, ...PRESET_IT_STAFF] });
    // Exactly the key of the route and nothing else.
    await make("exact", { permissions: [P.dashboardRead] });
});

beforeEach(async () => {
    cast = await seedCast(PREFIX);
    const now = Date.now();
    await insertAssigned(cast, 701, "in_progress", cast.s1, new Date(now - 2 * HOUR), { first_responded_at: new Date(now - 3 * HOUR) });
    await prisma.ticketChange.create({
        data: { ticket_number: ticketNumber(701), type: "assigned", version: 2, actor_id: cast.s1.person.id, after: {}, created_at: new Date(now - 5 * HOUR) },
    });
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
});
afterAll(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

describe.each(ENDPOINTS)("GET /api/app/tickets/dashboard/%s: the gate", (endpoint) => {
    const path = `${BASE}/${endpoint}`;

    test("401 without a token", async () => {
        expect((await get(path)).status).toBe(401);
    });

    test.each([
        ["the Requester P1", "rina"], ["the IT Staff S1", "staff"], ["Eka (Requester and IT Staff keys)", "eka"],
    ] as const)(
        "AC2, AC24, AB1: 403 for %s",
        async (_label, who) => {
            expect((await get(path, tokens[who])).status).toBe(403);
        },
    );

    test("AC1: 200 for an IT Admin, in the shared schema", async () => {
        const res = await get(path, tokens.admin);

        expect(res.status).toBe(200);
        expect(SCHEMAS[endpoint].safeParse((await res.json()).data).success).toBe(true);
    });

    test("AC3: 200 for Z (is_system, no key)", async () => {
        expect((await get(path, tokens.z)).status).toBe(200);
    });

    test("200 for an is_system account that holds the IT Staff keys (the bypass covers a non-actor key, no role is derived)", async () => {
        expect((await get(path, tokens.zstaff)).status).toBe(200);
    });

    test("200 for a person with exactly dashboard:read", async () => {
        expect((await get(path, tokens.exact)).status).toBe(200);
    });

    test("an IT Admin who also holds the IT Staff keys reads (the keys are a union)", async () => {
        expect((await get(path, tokens.both)).status).toBe(200);
    });

    test.each(["?scope=all", "?take=10000", "?assignee_id=x", "?page=1", "?sortBy=number"])("AB2: 422 for %s", async (query) => {
        const res = await get(`${path}${query}`, tokens.admin);

        expect(res.status).toBe(422);
        expect((await res.json()).code).toBe("VALIDATION_ERROR");
    });

    test("AB2: the query is checked before any read, and the key check runs first (a Requester with a bad query gets 403)", async () => {
        expect((await get(`${path}?scope=all`, tokens.rina)).status).toBe(403);
    });

    test("the answer goes through sendSuccess: status `success` and the data", async () => {
        const body = await (await get(path, tokens.admin)).json();

        expect(body.status).toBe("success");
        expect(Object.keys(body).sort()).toEqual(["data", "status"]);
    });

    test("AB3, AC21: the data keys equal the keys of the shared schema", async () => {
        const data = await dataOf(await get(path, tokens.admin));

        expect(Object.keys(data).sort()).toEqual(Object.keys(SCHEMAS[endpoint].shape).sort());
    });
});

describe("AB3, AC21: nothing beyond what the cards show", () => {
    const FORBIDDEN = ["email", "sub", "requester", "requester_id", "description", "priority", "holds_it_staff_key", "permissions"];
    const keysDeep = (value: unknown): string[] =>
        Array.isArray(value) ? value.flatMap(keysDeep)
            : value !== null && typeof value === "object" ? Object.entries(value).flatMap(([key, inner]) => [key, ...keysDeep(inner)])
                : [];

    test.each(ENDPOINTS)("%s holds no email, sub, requester, description, priority, or key flag at any depth", async (endpoint) => {
        const data = await dataOf(await get(`${BASE}/${endpoint}`, tokens.admin));

        const keys = keysDeep(data);
        expect(keys.length).toBeGreaterThan(0);
        for (const key of FORBIDDEN) expect(keys).not.toContain(key);
    });

    test("the late answer shows the late row of the fixture, and the text of the person, never the email", async () => {
        const text = JSON.stringify(await dataOf(await get(`${BASE}/late`, tokens.admin)));

        expect(text).toContain("TKT-701");
        expect(text).not.toContain("@test.local");
    });

    test("the first-response answer reads the fixture: one ticket of 120 minutes", async () => {
        const data = await dataOf(await get(`${BASE}/first-response`, tokens.admin));

        expect(data).toMatchObject({ ticket_count: 1, average_minutes: 120 });
    });
});

describe("AC20: the reads write nothing (BR12)", () => {
    test("three calls leave no activity log row and no `ticket_changes` row", async () => {
        const activity = () => prisma.loggingActivity.count({ where: { email: { startsWith: PREFIX } } });
        const changes = () => prisma.ticketChange.count();
        const [activityBefore, changesBefore] = [await activity(), await changes()];

        for (const endpoint of ENDPOINTS) expect((await get(`${BASE}/${endpoint}`, tokens.admin)).status).toBe(200);

        expect(await activity()).toBe(activityBefore);
        expect(await changes()).toBe(changesBefore);
    });

    test.each(["POST", "PUT", "PATCH", "DELETE"])("%s on a read path is not an endpoint", async (method) => {
        const res = await app.request(`${BASE}/late`, { method, headers: { Authorization: `Bearer ${tokens.admin}` } });

        expect([404, 405]).toContain(res.status);
    });
});

describe("the mount order (api.md: dashboard before /:number)", () => {
    test("GET /api/app/tickets/dashboard and /dashboard/late/1 answer 404 for an IT Admin", async () => {
        expect((await get(BASE, tokens.admin)).status).toBe(404);
        expect((await get(`${BASE}/late/1`, tokens.admin)).status).toBe(404);
    });

    test("GET /api/app/tickets/<number> still reaches the ticket detail", async () => {
        const ticket = await insertTicket(cast.requester, cast.category, { number: ticketNumber(702), title: "Detail" });
        const { accessToken } = await createSessionToken({ sub: cast.requester.sub, email: `${PREFIX}owner@test.local`, permissions: [P.ticketReadOwn] });

        const res = await get(`/api/app/tickets/${ticket.number}`, accessToken);

        expect(res.status).toBe(200);
        expect(ResponseTicketSchema.safeParse((await res.json()).data).success).toBe(true);
    });
});

describe("AB4: the routes sit behind the global limiter", () => {
    const namespaces: string[] = [];
    afterEach(async () => {
        for (const namespace of namespaces.splice(0)) {
            const keys = await redisClient.keys(`ratelimit:*:${namespace}:*`);
            if (keys.length) await redisClient.del(...keys);
        }
    });

    test("with the limiter mounted above the app routes, the second call in a window answers 429", async () => {
        // Same pattern as rate.limit.test.ts: the production middleware, one request per window, on the real app routes.
        const namespace = `test-limit-${crypto.randomUUID()}`;
        namespaces.push(namespace);
        const limited = new Hono();
        limited.onError((error, c) => c.json({ code: error instanceof AppError ? error.code : "ERROR" }, error instanceof AppError && error.statusCode === 429 ? 429 : 500));
        limited.use("*", rateLimiter({ namespace, maxRequests: 1, interval: 60, temporaryBlockDuration: 60 }));
        limited.route("/api/app", appRoutes);
        const previous = env.NODE_ENV;
        env.NODE_ENV = "production";
        try {
            const headers = { Authorization: `Bearer ${tokens.admin}` };

            expect((await limited.request(`${BASE}/late`, { headers })).status).toBe(200);
            expect((await limited.request(`${BASE}/workload`, { headers })).status).toBe(429);
        } finally {
            env.NODE_ENV = previous;
        }
    });

    test("the app skips the limiter only for /health, so no dashboard path opts out", async () => {
        const source = await Bun.file(new URL("../../../app.ts", import.meta.url)).text();

        expect(source).toContain('skipPaths: ["/health"]');
    });
});

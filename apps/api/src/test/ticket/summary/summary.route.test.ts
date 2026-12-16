import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import app from "../../../app.js";
import { env } from "../../../config/env.js";
import { redisClient } from "../../../config/redis.js";
import prisma from "../../../config/prisma.js";
import { AppError } from "../../../lib/errors.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { authenticate } from "../../../middleware/auth.js";
import { rateLimiter } from "../../../middleware/rate.limit.js";
import summaryRoute from "../../../modules/application/ticket/summary/summary.route.js";
import {
    ResponseTicketCategoryCountsSchema, ResponseTicketCountersSchema, ResponseTicketPriorityCountsSchema,
    ResponseTicketResolutionTimeSchema, ResponseTicketStatusCountsSchema,
} from "../../../modules/application/ticket/summary/summary.schema.js";
import { createSessionToken } from "../../helpers/session.js";
import { resetDatabase } from "../../setup.js";
import { seedFixtureC, ticketStatementsOf, type FixtureC } from "./summary.fixture.js";

// S7 T11: the routes and gates of the five reads (AC8, AC9, AC13, AC18, AC19, AC21, AC23, AB1, AB2, AB4, AB5, AB9). Prefix `tsrt-`.
const PREFIX = "tsrt-";
const BASE = "/api/app/tickets";
const P = PERMISSIONS.ticketing;

type Who = keyof FixtureC["people"] | "norole" | "ghost";
const tokens = {} as Record<Who, string>;
let fx: FixtureC;

const call = async (path: string, token?: string): Promise<Response> =>
    app.request(`${BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const dataOf = async (res: Response) => (await res.json()).data as Record<string, unknown>;
const emailOf = (sub: string) => `${sub}@test.local`;

beforeEach(async () => {
    await resetDatabase();
    fx = await seedFixtureC(PREFIX);
    // The route has no test clock. Fixture C dates itself in Jan 2027, so move the two grace periods to fixed dates that never flip:
    // TKT-6 closable since 2020 (counts), TKT-7 closable only in 2099 (does not count).
    await prisma.ticket.update({
        where: { number: fx.tickets["TKT-6"]!.number },
        data: { resolved_at: new Date("2020-01-08T03:00:00.000Z"), close_allowed_at: new Date("2020-01-15T03:00:00.000Z") },
    });
    await prisma.ticket.update({
        where: { number: fx.tickets["TKT-7"]!.number },
        data: { resolved_at: new Date("2099-01-18T03:00:00.000Z"), close_allowed_at: new Date("2099-01-25T03:00:00.000Z") },
    });
    const keys: Record<keyof FixtureC["people"], string[]> = {
        rina: [P.roleRequester], dani: [P.roleRequester], s1: [P.roleItStaff], s2: [P.roleItStaff], a1: [P.roleItAdmin],
        a2: [P.roleItAdmin, P.roleItStaff], z: [], eka: [P.roleRequester, P.roleItStaff],
    };
    for (const [who, list] of Object.entries(keys) as [keyof FixtureC["people"], string[]][]) {
        const { sub } = fx.people[who];
        tokens[who] = (await createSessionToken({ sub, email: emailOf(sub), permissions: list, is_system: who === "z" })).accessToken;
    }
    // A person with a key that is no role key, and a session whose person row does not exist.
    const norole = `${PREFIX}norole`;
    tokens.norole = (await createSessionToken({ sub: norole, email: emailOf(norole), permissions: [P.activityLogRead] })).accessToken;
    const ghost = `${PREFIX}ghost`;
    tokens.ghost = (await createSessionToken({ sub: ghost, email: emailOf(ghost), permissions: [P.roleRequester] })).accessToken;
});
afterEach(async () => {
    await resetDatabase();
});

const CARDS = [
    ["/dashboard/status-counts", ResponseTicketStatusCountsSchema],
    ["/dashboard/priority-counts", ResponseTicketPriorityCountsSchema],
    ["/dashboard/category-counts", ResponseTicketCategoryCountsSchema],
    ["/dashboard/resolution-time", ResponseTicketResolutionTimeSchema],
] as const;

describe("GET /counters: the gate", () => {
    test("401 without a session", async () => {
        expect((await call("/counters")).status).toBe(401);
    });

    test("403 for a person with no role key and no is_system", async () => {
        const { result, statements } = await ticketStatementsOf(() => call("/counters", tokens.norole));
        expect(result.status).toBe(403);
        expect(statements).toHaveLength(0);
    });

    test("403 for a session without a person row (no count runs)", async () => {
        const { result, statements } = await ticketStatementsOf(() => call("/counters", tokens.ghost));
        expect(result.status).toBe(403);
        expect(statements).toHaveLength(0);
    });
});

describe("GET /counters: the null pattern of the six role columns (AC7, AC8, AC9, AB3)", () => {
    const matrix: Array<[keyof FixtureC["people"], Record<"my_tickets" | "worklist" | "assignment_queue", number | null>]> = [
        ["rina", { my_tickets: 2, worklist: null, assignment_queue: null }],
        ["s1", { my_tickets: null, worklist: 3, assignment_queue: null }],
        ["a1", { my_tickets: null, worklist: null, assignment_queue: 2 }],
        ["a2", { my_tickets: null, worklist: 1, assignment_queue: 2 }],
        ["z", { my_tickets: null, worklist: null, assignment_queue: 2 }],
        ["eka", { my_tickets: null, worklist: 0, assignment_queue: null }],
    ];
    for (const [who, expected] of matrix) {
        test(`200 for ${who}: ${JSON.stringify(expected)}, with exactly the four keys`, async () => {
            const res = await call("/counters", tokens[who]);

            expect(res.status).toBe(200);
            const data = await dataOf(res);
            expect(Object.keys(data).sort()).toEqual(["assignment_queue", "generated_at", "my_tickets", "worklist"]);
            expect({ my_tickets: data.my_tickets, worklist: data.worklist, assignment_queue: data.assignment_queue }).toEqual(expected);
            expect(ResponseTicketCountersSchema.safeParse(data).success).toBe(true);
        });
    }

    test("AB9: a Staff session that lost the IT Staff key gets worklist null at the next request", async () => {
        const { sub } = fx.people.s1;
        const lost = (await createSessionToken({ sub, email: emailOf(sub), permissions: [P.roleRequester] })).accessToken;

        const data = await dataOf(await call("/counters", lost));

        expect(data.worklist).toBeNull();
    });

    test("the answer goes through sendSuccess: status success and a data object", async () => {
        const body = await (await call("/counters", tokens.rina)).json();
        expect(body.status).toBe("success");
        expect(typeof body.data).toBe("object");
    });
});

describe("GET /counters: no scope from the request (AC13, AB2)", () => {
    test.each([["person_id=x"], ["scope=all"], ["assignee_id=x"], ["requester_id=x"]])("422 for ?%s and no count is read", async (query) => {
        const { result, statements } = await ticketStatementsOf(() => call(`/counters?${query}`, tokens.rina));
        expect(result.status).toBe(422);
        expect(((await result.json()) as { code: string }).code).toBe("VALIDATION_ERROR");
        expect(statements).toHaveLength(0);
    });
});

describe("the four card endpoints (AB1, AB2, AB5, AC18, AC19, AC21)", () => {
    for (const [path, schema] of CARDS) {
        describe(path, () => {
            test("401 without a session", async () => {
                expect((await call(path)).status).toBe(401);
            });

            test.each([["rina"], ["s1"], ["eka"], ["s2"], ["dani"]] as const)("403 for %s and no read runs (AC18, AB1)", async (who) => {
                const { result, statements } = await ticketStatementsOf(() => call(path, tokens[who]));
                expect(result.status).toBe(403);
                expect(statements).toHaveLength(0);
            });

            test("403 for a person with no role key", async () => {
                expect((await call(path, tokens.norole)).status).toBe(403);
            });

            test.each([["a1"], ["z"], ["a2"]] as const)("200 for %s (AC19)", async (who) => {
                const res = await call(path, tokens[who]);
                expect(res.status).toBe(200);
                expect(schema.safeParse((await res.json()).data).success).toBe(true);
            });

            test("AC21, AB5: the data keys equal the keys of the shared answer schema", async () => {
                const data = await dataOf(await call(path, tokens.a1));
                expect(Object.keys(data).sort()).toEqual(Object.keys(schema.shape).sort());
            });

            test("422 for ?scope=all (AB2)", async () => {
                expect((await call(`${path}?scope=all`, tokens.a1)).status).toBe(422);
            });
        });
    }

    test("AC14 and AC16 end to end: the status and the priority cards give the totals of fixture C", async () => {
        const status = await dataOf(await call("/dashboard/status-counts", tokens.a1));
        const priority = await dataOf(await call("/dashboard/priority-counts", tokens.a1));
        expect(status.total).toBe(12);
        expect(priority.total).toBe(12);
    });
});

describe("the reads write nothing (AC23, BR19)", () => {
    test("after the five calls there is no activity log row and no ticket_changes row", async () => {
        const changesBefore = await prisma.ticketChange.count();
        const ticketsBefore = await prisma.ticket.findMany({ select: { number: true, version: true, updated_at: true }, orderBy: { number: "asc" } });

        for (const path of ["/counters", ...CARDS.map(([cardPath]) => cardPath)]) {
            expect((await call(path, tokens.a2)).status).toBe(200);
        }

        expect(await prisma.loggingActivity.count({ where: { email: { startsWith: PREFIX } } })).toBe(0);
        expect(await prisma.ticketChange.count()).toBe(changesBefore);
        expect(await prisma.ticket.findMany({ select: { number: true, version: true, updated_at: true }, orderBy: { number: "asc" } })).toEqual(ticketsBefore);
    });
});

describe("mount order (api.md)", () => {
    test("GET /1 still reaches the ticket detail", async () => {
        const res = await call("/1", tokens.rina);
        expect(res.status).toBe(200);
        expect((await dataOf(res)).number).toBe(1);
    });

    test("GET /counters/1 is a 404, not a ticket lookup", async () => {
        expect((await call("/counters/1", tokens.rina)).status).toBe(404);
    });

    test("POST on a summary path is not a route", async () => {
        const res = await app.request(`${BASE}/counters`, { method: "POST", headers: { Authorization: `Bearer ${tokens.rina}` } });
        expect([404, 405]).toContain(res.status);
    });
});

describe("the global limiter (AB4, S15)", () => {
    test("the summary routes sit behind a limiter: the second call in the window gets 429", async () => {
        const namespace = `test-limit-${crypto.randomUUID()}`;
        const limited = new Hono();
        limited.onError((error, c) => c.json({ code: error instanceof AppError ? error.code : "ERROR" }, error instanceof AppError && error.statusCode === 429 ? 429 : 500));
        limited.use("*", rateLimiter({ namespace, maxRequests: 1, interval: 60, temporaryBlockDuration: 60 }));
        limited.use("*", authenticate);
        limited.route(`${BASE}`, summaryRoute);
        const previous = env.NODE_ENV;
        env.NODE_ENV = "production";
        try {
            const headers = { Authorization: `Bearer ${tokens.rina}` };
            expect((await limited.request(`${BASE}/counters`, { headers })).status).toBe(200);
            expect((await limited.request(`${BASE}/counters`, { headers })).status).toBe(429);
        } finally {
            env.NODE_ENV = previous;
            const keys = await redisClient.keys(`ratelimit:*:${namespace}:*`);
            if (keys.length) await redisClient.del(...keys);
        }
    });
});

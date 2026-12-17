import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { ResponseTargetDefaultSchema } from "../../../modules/application/ticket/target-default/target-default.schema.js";
import { createSessionToken } from "../../helpers/session.js";

// Fixture prefix `ttr-` (subs and emails): cleanup deletes only these rows. The three default rows are restored after each test.
const PREFIX = "ttr-";
const PATH = "/api/app/target-defaults";
const DEFAULTS = { high_hours: 8, medium_hours: 24, low_hours: 48 };

type Who = "admin" | "z" | "rina" | "staff" | "eka" | "reader" | "manager";
const tokens = {} as Record<Who, string>;
const email = (who: Who) => `${PREFIX}${who}@test.local`;

const headers = (token?: string) => ({ ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" });
const call = (method: string, token?: string, body?: unknown) =>
    app.request(PATH, { method, headers: headers(token), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const dataOf = async (res: Response) => (await res.json()).data;
const rows = async () => Object.fromEntries((await prisma.ticketTargetDefault.findMany()).map((row) => [row.priority, row.resolution_hours]));
const updateRows = () => prisma.loggingActivity.findMany({ where: { email: email("admin"), activity: "UPDATE" } });

beforeAll(async () => {
    const make = async (who: Who, options: Omit<NonNullable<Parameters<typeof createSessionToken>[0]>, "sub" | "email">) => {
        tokens[who] = (await createSessionToken({ sub: `${PREFIX}${who}-sub`, email: email(who), ...options })).accessToken;
    };
    await make("admin", { permissions: [...PRESET_IT_ADMIN] });
    await make("z", { is_system: true, permissions: [] });
    await make("rina", { permissions: [...PRESET_REQUESTER] });
    await make("staff", { permissions: [...PRESET_IT_STAFF] });
    await make("eka", { permissions: [...PRESET_REQUESTER, ...PRESET_IT_STAFF] });
    await make("reader", { permissions: [PERMISSIONS.ticketing.targetDefaultRead] });
    await make("manager", { permissions: [PERMISSIONS.ticketing.targetDefaultManage] });
});

afterEach(async () => {
    await prisma.$executeRaw`
        INSERT INTO ticket_target_defaults (priority, resolution_hours, updated_at)
        VALUES ('high'::"TicketPriority", 8, now()), ('medium'::"TicketPriority", 24, now()), ('low'::"TicketPriority", 48, now())
        ON CONFLICT (priority) DO UPDATE SET resolution_hours = EXCLUDED.resolution_hours`;
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: PREFIX } } });
});
afterAll(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

describe("the gate of the two target-defaults endpoints", () => {
    test("AC3: 401 without a token on both", async () => {
        expect((await call("GET")).status).toBe(401);
        expect((await call("PUT", undefined, DEFAULTS)).status).toBe(401);
    });

    test.each([["a Requester", "rina"], ["an IT Staff", "staff"], ["Eka (Requester and IT Staff keys)", "eka"]] as const)(
        "AC2, AB16: 403 for %s on both, and no change",
        async (_label, who) => {
            expect((await call("GET", tokens[who])).status).toBe(403);
            expect((await call("PUT", tokens[who], { high_hours: 1, medium_hours: 2, low_hours: 3 })).status).toBe(403);

            expect(await rows()).toEqual({ high: 8, medium: 24, low: 48 });
            expect(await updateRows()).toHaveLength(0);
        },
    );

    test("AC4: Z (is_system, no key; the bypass covers both non-actor keys) reads and saves", async () => {
        expect((await call("GET", tokens.z)).status).toBe(200);
        expect((await call("PUT", tokens.z, DEFAULTS)).status).toBe(200);
    });

    test("the read key alone reads (200) and cannot save (403)", async () => {
        expect((await call("GET", tokens.reader)).status).toBe(200);
        expect((await call("PUT", tokens.reader, { high_hours: 1, medium_hours: 2, low_hours: 3 })).status).toBe(403);
        expect(await rows()).toEqual({ high: 8, medium: 24, low: 48 });
    });

    test("the manage key alone saves (200) and cannot read (403)", async () => {
        expect((await call("PUT", tokens.manager, DEFAULTS)).status).toBe(200);
        expect((await call("GET", tokens.manager)).status).toBe(403);
    });
});

describe("GET /api/app/target-defaults", () => {
    test("AC27: 200 with 8, 24, and 48 in the shared schema", async () => {
        const res = await call("GET", tokens.admin);

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTargetDefaultSchema.safeParse(data).success).toBe(true);
        expect(data).toEqual(DEFAULTS);
    });
});

describe("PUT /api/app/target-defaults", () => {
    test("AC28: 200, the read shows the new values, and one UPDATE activity row names the three values", async () => {
        const res = await call("PUT", tokens.admin, { high_hours: 6, medium_hours: 24, low_hours: 48 });

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTargetDefaultSchema.safeParse(data).success).toBe(true);
        expect(data).toEqual({ high_hours: 6, medium_hours: 24, low_hours: 48 });
        expect(await dataOf(await call("GET", tokens.admin))).toEqual(data);
        const logged = await updateRows();
        expect(logged).toHaveLength(1);
        expect(logged[0]?.description).toContain("6");
    });

    test.each([
        ["AC29: 0 hours", { high_hours: 0 }],
        ["AC29: 721 hours", { medium_hours: 721 }],
        ["AC29: 1.5 hours", { low_hours: 1.5 }],
        ["a negative number", { high_hours: -1 }],
        ["a string", { high_hours: "8" }],
        ["a missing key", { low_hours: undefined }],
        ["an extra key", { urgent_hours: 4 }],
    ])("422: %s, and nothing changes", async (_label, change) => {
        const res = await call("PUT", tokens.admin, { ...DEFAULTS, ...change });

        expect(res.status).toBe(422);
        expect(await rows()).toEqual({ high: 8, medium: 24, low: 48 });
        expect(await updateRows()).toHaveLength(0);
    });

    test("AC29: 1 and 720 hours are accepted", async () => {
        const res = await call("PUT", tokens.admin, { high_hours: 1, medium_hours: 720, low_hours: 720 });

        expect(res.status).toBe(200);
        expect(await rows()).toEqual({ high: 1, medium: 720, low: 720 });
    });

    test("AC72: 422 with a detail on high_hours and one on medium_hours for 100, 48, 24, and nothing changes", async () => {
        const res = await call("PUT", tokens.admin, { high_hours: 100, medium_hours: 48, low_hours: 24 });

        expect(res.status).toBe(422);
        const body = JSON.stringify(await res.json());
        expect(body).toContain("Jam prioritas tinggi tidak boleh lebih besar dari prioritas sedang");
        expect(body).toContain("Jam prioritas sedang tidak boleh lebih besar dari prioritas rendah");
        expect(await rows()).toEqual({ high: 8, medium: 24, low: 48 });
        expect(await updateRows()).toHaveLength(0);
    });

    test.each([
        ["high above medium", { high_hours: 30, medium_hours: 24, low_hours: 48 }, "Jam prioritas tinggi tidak boleh", "Jam prioritas sedang tidak boleh"],
        ["medium above low", { high_hours: 8, medium_hours: 60, low_hours: 48 }, "Jam prioritas sedang tidak boleh", "Jam prioritas tinggi tidak boleh"],
    ])("AC73: 422 for %s names only that pair, and nothing changes", async (_label, body, present, absent) => {
        const res = await call("PUT", tokens.admin, body);

        expect(res.status).toBe(422);
        const text = JSON.stringify(await res.json());
        expect(text).toContain(present);
        expect(text).not.toContain(absent);
        expect(await rows()).toEqual({ high: 8, medium: 24, low: 48 });
        expect(await updateRows()).toHaveLength(0);
    });

    test("AC74: equal values are accepted", async () => {
        const res = await call("PUT", tokens.admin, { high_hours: 24, medium_hours: 24, low_hours: 24 });

        expect(res.status).toBe(200);
        expect(await rows()).toEqual({ high: 24, medium: 24, low: 24 });
    });

    test("AC75: a valid order is accepted, and a broken order gives 401 without a token and 403 for a Requester", async () => {
        expect((await call("PUT", tokens.admin, { high_hours: 6, medium_hours: 24, low_hours: 720 })).status).toBe(200);
        const broken = { high_hours: 100, medium_hours: 48, low_hours: 24 };
        expect((await call("PUT", undefined, broken)).status).toBe(401);
        expect((await call("PUT", tokens.rina, broken)).status).toBe(403);
    });

    test("AC76: a stored broken order (a save before BR24) is read as stored, and one valid save repairs it", async () => {
        await prisma.ticketTargetDefault.update({ where: { priority: "high" }, data: { resolution_hours: 100 } });
        await prisma.ticketTargetDefault.update({ where: { priority: "medium" }, data: { resolution_hours: 48 } });
        await prisma.ticketTargetDefault.update({ where: { priority: "low" }, data: { resolution_hours: 24 } });

        const read = await call("GET", tokens.admin);
        expect(read.status).toBe(200);
        expect(await dataOf(read)).toEqual({ high_hours: 100, medium_hours: 48, low_hours: 24 });
        expect((await call("PUT", tokens.admin, { high_hours: 100, medium_hours: 48, low_hours: 24 })).status).toBe(422);

        expect((await call("PUT", tokens.admin, DEFAULTS)).status).toBe(200);
        expect(await rows()).toEqual({ high: 8, medium: 24, low: 48 });
    });

    test("S06: 413 above 32 KiB, and nothing changes", async () => {
        const res = await call("PUT", tokens.admin, { ...DEFAULTS, pad: "x".repeat(40_000) });

        expect(res.status).toBe(413);
        expect(await rows()).toEqual({ high: 8, medium: 24, low: 48 });
    });

    test("a delete and a post get 404 or 405 from the router", async () => {
        expect([404, 405]).toContain((await call("DELETE", tokens.admin)).status);
        expect([404, 405]).toContain((await call("POST", tokens.admin, DEFAULTS)).status);
    });
});

import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { PERMISSIONS } from "../../lib/permissions.js";
import { jakartaToday } from "../../lib/working-time.js";
import {
    ResponseHolidayCreateSchema,
    ResponseHolidayDeleteSchema,
    ResponseHolidayItemSchema,
    ResponseHolidayListSchema,
} from "../../modules/application/holiday/holiday.schema.js";
import { createSessionToken } from "../helpers/session.js";

// The routes read the real clock, so every date is built from the year of today in Asia/Jakarta (the window is year -1 to +2).
// Fixture prefix `hrt-` (subs and emails): cleanup deletes only these rows.
const PREFIX = "hrt-";
const PATH = "/api/app/holidays";
const YEAR = Number(jakartaToday(new Date()).slice(0, 4));
const date = (year: number, month: string, day: string) => `${year}-${month}-${day}`;

type Who = "admin" | "z" | "rina" | "staff" | "eka" | "reader" | "manager";
const tokens = {} as Record<Who, string>;
const email = (who: Who) => `${PREFIX}${who}@test.local`;

const headers = (token?: string) => ({ ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" });
const call = (method: string, path = "", token?: string, body?: unknown) =>
    app.request(`${PATH}${path}`, { method, headers: headers(token), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const dataOf = async (res: Response) => (await res.json()).data;
const messageOf = async (res: Response) => JSON.stringify(await res.json());
const failedFieldOf = async (res: Response): Promise<unknown[]> =>
    ((await res.json()).details as { path: unknown[] }[]).map((issue) => issue.path[0]);
const stored = async () =>
    (await prisma.holiday.findMany({ orderBy: { date: "asc" } })).map((row) => [row.date.toISOString().slice(0, 10), row.name]);
const seed = (rows: [string, string][]) =>
    prisma.holiday.createMany({ data: rows.map(([text, name]) => ({ date: new Date(`${text}T00:00:00.000Z`), name })) });
const logRows = (activity: "CREATE" | "UPDATE" | "DELETE") =>
    prisma.loggingActivity.findMany({ where: { email: email("admin"), activity }, orderBy: { id: "asc" } });

beforeAll(async () => {
    const make = async (who: Who, options: Omit<NonNullable<Parameters<typeof createSessionToken>[0]>, "sub" | "email">) => {
        tokens[who] = (await createSessionToken({ sub: `${PREFIX}${who}-sub`, email: email(who), ...options })).accessToken;
    };
    await make("admin", { permissions: [...PRESET_IT_ADMIN] });
    await make("z", { is_system: true, permissions: [] });
    await make("rina", { permissions: [...PRESET_REQUESTER] });
    await make("staff", { permissions: [...PRESET_IT_STAFF] });
    await make("eka", { permissions: [...PRESET_REQUESTER, ...PRESET_IT_STAFF] });
    await make("reader", { permissions: [PERMISSIONS.ticketing.holidayRead] });
    await make("manager", { permissions: [PERMISSIONS.ticketing.holidayManage] });
});

afterEach(async () => {
    // Unfiltered on purpose (T06): the routes create rows with any name and the list cases read the whole table; the `_test` database is private and serial.
    await prisma.holiday.deleteMany();
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: PREFIX } } });
});
afterAll(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

describe("the gate of the four holiday endpoints", () => {
    test("AC2: 401 without a session on the four routes", async () => {
        const day = date(YEAR, "12", "25");

        expect((await call("GET")).status).toBe(401);
        expect((await call("POST", "", undefined, { start_date: day, name: "Natal" })).status).toBe(401);
        expect((await call("PATCH", `/${day}`, undefined, { name: "Natal" })).status).toBe(401);
        expect((await call("DELETE", `/${day}`)).status).toBe(401);
    });

    test.each([["an IT Staff", "staff"], ["a Requester", "rina"], ["Eka (Requester and IT Staff keys)", "eka"]] as const)(
        "AC2: 403 for %s on the four routes, and nothing changes",
        async (_label, who) => {
            const day = date(YEAR, "12", "25");
            await seed([[day, "Natal"]]);

            expect((await call("GET", "", tokens[who])).status).toBe(403);
            expect((await call("POST", "", tokens[who], { start_date: date(YEAR, "12", "26"), name: "Libur" })).status).toBe(403);
            expect((await call("PATCH", `/${day}`, tokens[who], { name: "Ganti" })).status).toBe(403);
            expect((await call("DELETE", `/${day}`, tokens[who])).status).toBe(403);

            expect(await stored()).toEqual([[day, "Natal"]]);
            expect(await prisma.loggingActivity.count({ where: { email: email(who) } })).toBe(0);
        },
    );

    test("AC1: the IT Admin (A1) and Z (is_system, no key) get 200 on the list", async () => {
        expect((await call("GET", "", tokens.admin)).status).toBe(200);
        expect((await call("GET", "", tokens.z)).status).toBe(200);
    });

    test("holiday:read alone gets 200 on the list and 403 on the three writes", async () => {
        const day = date(YEAR, "12", "25");
        await seed([[day, "Natal"]]);

        expect((await call("GET", "", tokens.reader)).status).toBe(200);
        expect((await call("POST", "", tokens.reader, { start_date: date(YEAR, "12", "26"), name: "Libur" })).status).toBe(403);
        expect((await call("PATCH", `/${day}`, tokens.reader, { name: "Ganti" })).status).toBe(403);
        expect((await call("DELETE", `/${day}`, tokens.reader)).status).toBe(403);
        expect(await stored()).toEqual([[day, "Natal"]]);
    });

    test("holiday:manage alone writes (200 or 201) and gets 403 on the list", async () => {
        const day = date(YEAR, "12", "25");
        await seed([[day, "Natal"]]);

        expect((await call("GET", "", tokens.manager)).status).toBe(403);
        expect((await call("PATCH", `/${day}`, tokens.manager, { name: "Ganti" })).status).toBe(200);
        expect((await call("DELETE", `/${day}`, tokens.manager)).status).toBe(200);
    });

    test("AB1: the key gate runs before the lookup: a Requester gets 403 for an unknown date, not 404", async () => {
        expect((await call("PATCH", `/${date(YEAR, "06", "01")}`, tokens.rina, { name: "X" })).status).toBe(403);
        expect((await call("DELETE", `/${date(YEAR, "06", "01")}`, tokens.rina)).status).toBe(403);
    });
});

describe("GET /api/app/holidays", () => {
    test("AC20: the answer holds year, years, missing_years, and the items in date order, in the shared schema", async () => {
        await seed([[date(YEAR, "12", "25"), "Natal"], [date(YEAR, "01", "01"), "Tahun Baru"]]);

        const res = await call("GET", "", tokens.admin);

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseHolidayListSchema.safeParse(data).success).toBe(true);
        expect(data.year).toBe(YEAR);
        expect(data.years).toEqual([YEAR - 1, YEAR, YEAR + 1, YEAR + 2]);
        expect(Array.isArray(data.missing_years)).toBe(true);
        expect(data.items).toEqual([
            { date: date(YEAR, "01", "01"), name: "Tahun Baru" },
            { date: date(YEAR, "12", "25"), name: "Natal" },
        ]);
    });

    test("AC20: ?year= gives that year; an empty year gives no items", async () => {
        await seed([[date(YEAR + 1, "01", "01"), "Tahun Baru"]]);

        expect((await dataOf(await call("GET", `?year=${YEAR + 1}`, tokens.admin))).items).toEqual([
            { date: date(YEAR + 1, "01", "01"), name: "Tahun Baru" },
        ]);
        expect((await dataOf(await call("GET", `?year=${YEAR + 2}`, tokens.admin))).items).toEqual([]);
    });

    test.each([[`${YEAR + 3}`], [`${YEAR - 2}`], ["abc"], ["2026.5"]])("AC20: ?year=%s gives 422", async (year) => {
        expect((await call("GET", `?year=${year}`, tokens.admin)).status).toBe(422);
    });
});

describe("POST /api/app/holidays", () => {
    test("AC3: a range gives 201 with two items in the shared schema", async () => {
        const res = await call("POST", "", tokens.admin, { start_date: date(YEAR, "12", "24"), end_date: date(YEAR, "12", "25"), name: "Cuti Natal" });

        expect(res.status).toBe(201);
        const data = await dataOf(res);
        expect(ResponseHolidayCreateSchema.safeParse(data).success).toBe(true);
        expect(data.items).toEqual([{ date: date(YEAR, "12", "24"), name: "Cuti Natal" }, { date: date(YEAR, "12", "25"), name: "Cuti Natal" }]);
    });

    test("AC7: a taken date gives 409 HOLIDAY_DATE_TAKEN with details.dates, and nothing is saved", async () => {
        await seed([[date(YEAR, "12", "25"), "Natal"]]);

        const res = await call("POST", "", tokens.admin, { start_date: date(YEAR, "12", "24"), end_date: date(YEAR, "12", "26"), name: "Libur" });

        expect(res.status).toBe(409);
        const body = await res.json();
        expect(body.code).toBe("HOLIDAY_DATE_TAKEN");
        expect(body.details).toEqual({ dates: [date(YEAR, "12", "25")] });
        expect(await stored()).toEqual([[date(YEAR, "12", "25"), "Natal"]]);
        expect(await logRows("CREATE")).toHaveLength(0);
    });

    test.each([
        ["AC5: an end before the start", { start_date: "2026-12-26", end_date: "2026-12-25", name: "X" }, "end_date"],
        ["AC6 and AB2: a range of 15 dates", { start_date: "2026-12-01", end_date: "2026-12-15", name: "X" }, "end_date"],
        ["AC9: a blank name", { start_date: "2026-12-25", name: "   " }, "name"],
        ["AC9: a name of 101 characters", { start_date: "2026-12-25", name: "x".repeat(101) }, "name"],
        ["AC10: 2027-02-30", { start_date: "2027-02-30", name: "X" }, "start_date"],
        ["AC10: a timestamp", { start_date: "2026-12-25T00:00:00Z", name: "X" }, "start_date"],
        ["AC10: a date in the wrong order", { start_date: "25-12-2026", name: "X" }, "start_date"],
        ["a missing start date", { name: "X" }, "start_date"],
    ])("422: %s, and nothing is saved", async (_label, body, field) => {
        const res = await call("POST", "", tokens.admin, body);

        expect(res.status).toBe(422);
        expect(await messageOf(res)).toContain(field);
        expect(await prisma.holiday.count()).toBe(0);
    });

    test("AC10: a date outside the year window (year of today minus 2) gives 422 on start_date", async () => {
        const res = await call("POST", "", tokens.admin, { start_date: date(YEAR - 2, "12", "31"), name: "Lama" });

        expect(res.status).toBe(422);
        expect(await messageOf(res)).toContain("start_date");
        expect(await prisma.holiday.count()).toBe(0);
    });

    test("AB3: an unknown key gives 422", async () => {
        const res = await call("POST", "", tokens.admin, { start_date: date(YEAR, "12", "25"), name: "Natal", color: "red" });

        expect(res.status).toBe(422);
        expect(await prisma.holiday.count()).toBe(0);
    });

    test("AB5: a name with markup is stored and returned as typed", async () => {
        const res = await call("POST", "", tokens.admin, { start_date: date(YEAR, "12", "25"), name: "<script>alert(1)</script>" });

        expect(res.status).toBe(201);
        expect((await dataOf(res)).items[0].name).toBe("<script>alert(1)</script>");
        expect(await stored()).toEqual([[date(YEAR, "12", "25"), "<script>alert(1)</script>"]]);
    });

    test("S06: a body over 32 KiB gives 413", async () => {
        const res = await call("POST", "", tokens.admin, { start_date: date(YEAR, "12", "25"), name: "Natal", pad: "x".repeat(40_000) });

        expect(res.status).toBe(413);
        expect(await prisma.holiday.count()).toBe(0);
    });
});

describe("PATCH /api/app/holidays/:date", () => {
    test("AC12: the rename gives 200 with the date and the new name; the date stays", async () => {
        const day = date(YEAR, "12", "25");
        await seed([[day, "Natal"]]);

        const res = await call("PATCH", `/${day}`, tokens.admin, { name: "Hari Natal" });

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseHolidayItemSchema.safeParse(data).success).toBe(true);
        expect(data).toEqual({ date: day, name: "Hari Natal" });
        expect(await stored()).toEqual([[day, "Hari Natal"]]);
    });

    test("AC12: a body with `date` gives 422 and nothing changes", async () => {
        const day = date(YEAR, "12", "25");
        await seed([[day, "Natal"]]);

        const res = await call("PATCH", `/${day}`, tokens.admin, { name: "Hari Natal", date: date(YEAR, "12", "26") });

        expect(res.status).toBe(422);
        expect(await stored()).toEqual([[day, "Natal"]]);
    });

    test("AC12: an unknown date gives 404 HOLIDAY_NOT_FOUND", async () => {
        const res = await call("PATCH", `/${date(YEAR, "06", "01")}`, tokens.admin, { name: "X" });

        expect(res.status).toBe(404);
        expect(await messageOf(res)).toContain("HOLIDAY_NOT_FOUND");
    });

    test.each([["2027-02-30"], ["25-12-2026"], ["abc"]])("AB6: the malformed date %s in the path gives 422", async (bad) => {
        expect((await call("PATCH", `/${bad}`, tokens.admin, { name: "X" })).status).toBe(422);
        expect((await call("DELETE", `/${bad}`, tokens.admin)).status).toBe(422);
    });

    test("AC9: a blank name gives 422", async () => {
        const day = date(YEAR, "12", "25");
        await seed([[day, "Natal"]]);

        expect((await call("PATCH", `/${day}`, tokens.admin, { name: " " })).status).toBe(422);
        expect(await stored()).toEqual([[day, "Natal"]]);
    });

    test("S06: a body over 32 KiB gives 413", async () => {
        const day = date(YEAR, "12", "25");
        await seed([[day, "Natal"]]);

        expect((await call("PATCH", `/${day}`, tokens.admin, { name: "X", pad: "x".repeat(40_000) })).status).toBe(413);
    });
});

describe("DELETE /api/app/holidays/:date", () => {
    test("AC13: the first delete gives 200, the second gives 404", async () => {
        const day = date(YEAR, "12", "25");
        await seed([[day, "Natal"]]);

        const first = await call("DELETE", `/${day}`, tokens.admin);
        const second = await call("DELETE", `/${day}`, tokens.admin);

        expect(first.status).toBe(200);
        const data = await dataOf(first);
        expect(ResponseHolidayDeleteSchema.safeParse(data).success).toBe(true);
        expect(data).toEqual({ date: day });
        expect(second.status).toBe(404);
        expect(await prisma.holiday.count()).toBe(0);
    });
});

describe("the activity log (AC23)", () => {
    test("one CREATE with both dates and the name, one UPDATE, one DELETE; the no-op rename writes none", async () => {
        const first = date(YEAR, "12", "24");
        const second = date(YEAR, "12", "25");

        await call("POST", "", tokens.admin, { start_date: first, end_date: second, name: "Cuti Natal" });
        await call("PATCH", `/${first}`, tokens.admin, { name: "Cuti Natal" });
        await call("PATCH", `/${first}`, tokens.admin, { name: "Cuti Bersama" });
        await call("DELETE", `/${second}`, tokens.admin);

        const created = await logRows("CREATE");
        const updated = await logRows("UPDATE");
        const deleted = await logRows("DELETE");
        expect(created).toHaveLength(1);
        expect(created[0]!.description).toContain(first);
        expect(created[0]!.description).toContain(second);
        expect(created[0]!.description).toContain("Cuti Natal");
        expect(updated).toHaveLength(1);
        expect(updated[0]!.description).toContain(first);
        expect(updated[0]!.description).toContain("Cuti Bersama");
        expect(deleted).toHaveLength(1);
        expect(deleted[0]!.description).toContain(second);
    });

    // S26, L139, E04: a control character in a name is refused with 422, so no log line can be forged and a NUL byte never reaches Postgres (it gave a 500).
    test.each([["a newline", "Natal\n[FAKE] ADMIN"], ["a NUL byte", "Na\u0000tal"], ["a tab", "Hari\tNatal"], ["DEL", "Natal\u007f"]])(
        "S26: %s in the name gives 422 on name for the add and the rename, and writes no row and no log",
        async (_label, name) => {
            const day = date(YEAR, "12", "25");
            await seed([[date(YEAR, "12", "26"), "Boxing"]]);

            const add = await call("POST", "", tokens.admin, { start_date: day, name });
            const rename = await call("PATCH", `/${date(YEAR, "12", "26")}`, tokens.admin, { name });

            expect(add.status).toBe(422);
            expect(await failedFieldOf(add)).toEqual(["name"]);
            expect(rename.status).toBe(422);
            expect(await failedFieldOf(rename)).toEqual(["name"]);
            expect(await stored()).toEqual([[date(YEAR, "12", "26"), "Boxing"]]);
            expect(await prisma.loggingActivity.count({ where: { email: email("admin") } })).toBe(0);
        },
    );

    test("a refused request writes no log row", async () => {
        await call("POST", "", tokens.admin, { start_date: "2027-02-30", name: "X" });
        await call("DELETE", `/${date(YEAR, "06", "01")}`, tokens.admin);

        expect(await prisma.loggingActivity.count({ where: { email: email("admin") } })).toBe(0);
    });
});

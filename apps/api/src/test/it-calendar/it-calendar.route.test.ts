import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Category } from "@prisma/client";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { addCalendarDays } from "../../lib/calendar-date.js";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { PERMISSIONS } from "../../lib/permissions.js";
import { jakartaToday } from "../../lib/working-time.js";
import { ResponseCalendarEntriesSchema, ResponseCalendarItStaffSchema } from "../../modules/application/it-calendar/it-calendar.schema.js";
import { createSessionToken } from "../helpers/session.js";
import { cleanupCalendar, createPerson, freeHolidayYear, insertAssignedTickets, insertCalendarTicket, seedCategory, wib, type TestPerson } from "./it-calendar.fixture.js";

// Fixture prefix `calr-` (subs, emails, holiday names): cleanup deletes only these rows.
const PREFIX = "calr-";
const BASE = "/api/app/it-calendar";

type Who = "rina" | "dani" | "s1" | "a1" | "z" | "noa" | "rinaAsStaff" | "ghost" | "exact";
const tokens = {} as Record<Who, string>;
let category: Category;
let people: { rina: TestPerson; dani: TestPerson; gita: TestPerson; s1: TestPerson; s2: TestPerson; a1: TestPerson };

// The route reads the real clock, so the fixtures are relative to today in Asia/Jakarta (the dates themselves are proven in the service test).
const today = (): string => jakartaToday(new Date());
const at = (offsetDays: number, time = "09:00:00"): Date => wib(`${addCalendarDays(today(), offsetDays)}T${time}`);
const window = (): string => `from=${addCalendarDays(today(), -30)}&to=${addCalendarDays(today(), 30)}`;

const get = (path: string, token?: string) => app.request(`${BASE}${path}`, { method: "GET", headers: token ? { Authorization: `Bearer ${token}` } : {} });
const bodyOf = async (res: Response) => (await res.json()) as { data?: unknown; code?: string; message?: string };

async function seedFixtures(): Promise<Record<string, number>> {
    const { rina, dani, gita, s1, s2 } = people;
    const numbers: Record<string, number> = {};
    const add = async (title: string, owner: TestPerson, spec: Omit<Parameters<typeof insertCalendarTicket>[2], "title">) => {
        numbers[title] = (await insertCalendarTicket(owner, category, { title, ...spec })).number;
    };
    await add("Printer gudang", rina, { status: "new", assignee: s1, priority: "medium", assigned_at: at(-2), target_at: at(2) });
    await add("Email tidak masuk", dani, { status: "in_progress", assignee: s1, priority: "high", assigned_at: at(-9), started_at: at(-8), target_at: at(-5) });
    await add("VPN putus", rina, { status: "waiting_requester", assignee: s2, priority: "low", assigned_at: at(-7), started_at: at(-6), target_at: at(6) });
    await add("Akses folder", dani, { type: "access", status: "resolved", assignee: s2, assigned_at: at(-10), started_at: at(-9), resolved_at: at(-7), target_at: at(-3) });
    await add("Ganti mouse", gita, { status: "closed", assignee: s1, assigned_at: at(-10), started_at: at(-9), resolved_at: at(-8), target_at: at(-3) });
    await add("Laptop lambat", rina, { status: "new" });
    await add("Ditolak", dani, { status: "rejected" });
    await add("Dibatalkan", rina, { status: "cancelled" });
    return numbers;
}

beforeEach(async () => {
    category = await seedCategory();
    const rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    const dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}gudang` });
    const gita = await createPerson(PREFIX, "gita", { name: "Gita", departmentSlug: null });
    const s1 = await createPerson(PREFIX, "s1", { name: "Rani Pratama", departmentSlug: null, keys: { it_staff: true } });
    const s2 = await createPerson(PREFIX, "s2", { name: "Budi Santoso", departmentSlug: null, keys: { it_staff: true } });
    const a1 = await createPerson(PREFIX, "a1", { name: "Admin Satu", departmentSlug: null, keys: { it_admin: true } });
    const z = await createPerson(PREFIX, "z", { name: "Z", isSystem: true, keys: {} });
    people = { rina, dani, gita, s1, s2, a1 };
    const make = async (who: Who, sub: string, options: Omit<NonNullable<Parameters<typeof createSessionToken>[0]>, "sub" | "email">) => {
        tokens[who] = (await createSessionToken({ sub, email: `${PREFIX}${who}@test.local`, ...options })).accessToken;
    };
    await make("rina", rina.sub, { permissions: [...PRESET_REQUESTER] });
    await make("dani", dani.sub, { permissions: [...PRESET_REQUESTER] });
    await make("s1", s1.sub, { permissions: [...PRESET_IT_STAFF] });
    await make("a1", a1.sub, { permissions: [...PRESET_IT_ADMIN] });
    await make("z", z.sub, { is_system: true, permissions: [] });
    // Noa has no calendar key (only a key of another module). Rina can also lose the Requester keys and keep the IT Staff keys (AC47).
    await make("noa", `${PREFIX}noa-sub`, { permissions: [PERMISSIONS.ticketing.activityLogRead] });
    await make("rinaAsStaff", rina.sub, { permissions: [...PRESET_IT_STAFF] });
    // Exactly `calendar:read` and no ticket key (rbac BR14: no extended field, no filter that needs a ticket key).
    await make("exact", s1.sub, { permissions: [PERMISSIONS.ticketing.calendarRead] });
    // The Requester keys with no person row (a session from before the directory existed).
    await make("ghost", `${PREFIX}ghost-sub`, { permissions: [...PRESET_REQUESTER] });
});
afterEach(async () => {
    await cleanupCalendar(PREFIX);
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

type Entry = { title: string; can_open: boolean; detail: { number: number; priority: string; is_overdue: boolean } | null; [key: string]: unknown };
const entriesOf = async (res: Response): Promise<Entry[]> => {
    const parsed = ResponseCalendarEntriesSchema.safeParse((await bodyOf(res)).data);
    expect(parsed.success).toBe(true);
    return parsed.success ? (parsed.data.entries as unknown as Entry[]) : [];
};
const byTitle = (entries: Entry[], title: string): Entry => {
    const entry = entries.find((item) => item.title === title);
    if (!entry) throw new Error(`no entry ${title}`);
    return entry;
};

describe("the gate on both endpoints (S01, AC1, AC2)", () => {
    test("AC2: no session is 401, and a session without calendar:read is 403, before the query is read", async () => {
        for (const path of [`/entries?${window()}`, "/it-staff", "/entries?role=it_admin"]) {
            expect((await get(path)).status).toBe(401);
            const res = await get(path, tokens.noa);
            expect(res.status).toBe(403);
            expect((await bodyOf(res)).code).toBe("FORBIDDEN");
        }
    });

    test("AC1: Rina, IT Staff S1, the IT Admin A1, and Z read the calendar (200)", async () => {
        await seedFixtures();

        for (const who of ["rina", "s1", "a1", "z"] as const) {
            const res = await get(`/entries?${window()}`, tokens[who]);
            expect(res.status).toBe(200);
            expect(ResponseCalendarEntriesSchema.safeParse((await bodyOf(res)).data).success).toBe(true);
            const staff = await get("/it-staff", tokens[who]);
            expect(staff.status).toBe(200);
            expect(ResponseCalendarItStaffSchema.safeParse((await bodyOf(staff)).data).success).toBe(true);
        }
    });

    test("BR2: the calendar has no write route: POST, PUT, PATCH, and DELETE on both paths are 404, for the IT Admin too", async () => {
        for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
            for (const path of ["/entries", "/it-staff"]) {
                const res = await app.request(`${BASE}${path}`, { method, headers: { Authorization: `Bearer ${tokens.a1}`, "Content-Type": "application/json" }, body: "{}" });
                expect(res.status).toBe(404);
            }
        }
    });

    test("a person with exactly calendar:read gets 200 on both endpoints, and a ticket filter that needs a ticket key is 403", async () => {
        await seedFixtures();

        expect((await get(`/entries?${window()}`, tokens.exact)).status).toBe(200);
        expect((await get("/it-staff", tokens.exact)).status).toBe(200);
        const refused = await get(`/entries?${window()}&type=access`, tokens.exact);
        expect(refused.status).toBe(403);
        expect((await bodyOf(refused)).code).toBe("CALENDAR_FILTER_FORBIDDEN");
    });

    test("a Requester key set with no person row is 403 on both endpoints", async () => {
        expect((await get(`/entries?${window()}`, tokens.ghost)).status).toBe(403);
        expect((await get("/it-staff", tokens.ghost)).status).toBe(403);
    });

    test("AC47: Rina with only the IT Staff keys reads the staff view; with no calendar key she gets 403", async () => {
        await seedFixtures();

        const entries = await entriesOf(await get(`/entries?${window()}`, tokens.rinaAsStaff));

        expect(entries.every((entry) => entry.detail !== null)).toBe(true);
        // As IT Staff she opens only tickets assigned to her, so her own requests are not open to her (S6 ADR 0016 decision 7).
        expect(byTitle(entries, "VPN putus").can_open).toBe(false);
        expect((await get(`/entries?${window()}`, tokens.noa)).status).toBe(403);
    });
});

describe("the window and the strict query (BR8, AC15, AC16, AB3, AB6)", () => {
    test("AC15: a window of 62 days is 200", async () => {
        const res = await get("/entries?from=2027-01-01&to=2027-03-03", tokens.a1);

        expect(res.status).toBe(200);
    });

    test("AC16, AB3: 63 days, `to` before `from`, a date that does not exist, and a huge window are 422", async () => {
        for (const search of [
            "from=2027-01-01&to=2027-03-04",
            "from=2027-01-10&to=2027-01-09",
            "from=2027-02-30&to=2027-03-01",
            "from=2027-01-01&to=2027-01-01T00:00:00Z",
            "from=01/01/2027&to=2027-01-05",
            "from=2000-01-01&to=2099-12-31",
            "to=2027-01-05",
        ]) {
            const res = await get(`/entries?${search}`, tokens.a1);
            expect(res.status).toBe(422);
            expect((await bodyOf(res)).code).toBe("VALIDATION_ERROR");
        }
    });

    test("AB6: a key that the schema does not know (role, viewer, fields) is 422, and the role comes from the session", async () => {
        await seedFixtures();

        for (const extra of ["role=it_admin", "viewer=x", "fields=number"]) {
            expect((await get(`/entries?${window()}&${extra}`, tokens.rina)).status).toBe(422);
        }
        // A client that claims IT Admin in the query gets no extended field.
        const entries = await entriesOf(await get(`/entries?${window()}`, tokens.rina));
        expect(byTitle(entries, "Email tidak masuk").detail).toBeNull();
    });

    test("a value outside its enum is 422: staff_id, label, type, mine", async () => {
        for (const extra of ["staff_id=abc", "label=late", "type=other", "mine=maybe"]) {
            expect((await get(`/entries?${window()}&${extra}`, tokens.a1)).status).toBe(422);
        }
    });
});

describe("the viewer filter on the wire (BR9, N5, AB1, AC18 to AC24, AC46)", () => {
    test("AC18 and AB1: Dani gets, for the ticket of Rina, the five fields and can_open only (raw JSON)", async () => {
        const numbers = await seedFixtures();
        const res = await get(`/entries?${window()}`, tokens.dani);
        const raw = await res.text();

        const entry = byTitle(JSON.parse(raw).data.entries as Entry[], "Printer gudang");
        expect(Object.keys(entry).sort()).toEqual(["assignee", "can_open", "department", "detail", "end_date", "helpers", "label", "start_date", "title"]);
        expect(entry.detail).toBeNull();
        expect(entry.can_open).toBe(false);
        expect(entry.department).toEqual({ slug: `${PREFIX}gudang`, display_name: "Gudang" });
        expect(entry.assignee).toEqual({ id: people.s1.person.id, name: "Rani Pratama" });
        // The raw answer holds no other person's ticket number, no requester identity, and none of the hidden keys.
        expect(raw).not.toContain(people.rina.person.id);
        expect(raw).not.toContain(people.rina.person.email);
        expect(raw).not.toContain("Rina");
        // The envelope holds `"status":"success"`, so the hidden keys are checked on `data` only.
        const rawData = JSON.stringify(JSON.parse(raw).data);
        for (const key of ['"description"', '"requester"', '"requester_id"', '"target_at"', '"status"', '"type"']) expect(rawData).not.toContain(key);
        // Dani sees the number of only his own tickets.
        const numbersInRaw = [...raw.matchAll(/"number":(\d+)/g)].map((match) => Number(match[1])).sort();
        expect(numbersInRaw).toEqual([numbers["Email tidak masuk"]!, numbers["Akses folder"]!].sort());
    });

    test("AC19: Dani gets the number, the priority, and the late mark on his own overdue ticket", async () => {
        const numbers = await seedFixtures();

        const entry = byTitle(await entriesOf(await get(`/entries?${window()}`, tokens.dani)), "Email tidak masuk");

        expect(entry.detail).toEqual({ number: numbers["Email tidak masuk"]!, priority: "high", is_overdue: true });
        expect(entry.can_open).toBe(true);
    });

    test("AC20: IT Staff S1 gets a filled detail on every entry", async () => {
        await seedFixtures();

        const entries = await entriesOf(await get(`/entries?${window()}`, tokens.s1));

        expect(entries.map((entry) => entry.title).sort()).toEqual(["Akses folder", "Email tidak masuk", "Ganti mouse", "Printer gudang", "VPN putus"]);
        expect(entries.every((entry) => entry.detail !== null)).toBe(true);
    });

    test("AC21: the title is byte-equal in the answers of Dani and Rina, and no entry of any viewer has a `type` key", async () => {
        await seedFixtures();
        const titleOf = async (token: string) => byTitle(await entriesOf(await get(`/entries?${window()}`, token)), "Akses folder").title;

        expect(await titleOf(tokens.dani)).toBe("Akses folder");
        expect(await titleOf(tokens.rina)).toBe("Akses folder");
        for (const who of ["dani", "rina", "s1", "a1", "z"] as const) {
            const raw = await (await get(`/entries?${window()}`, tokens[who])).text();
            for (const entry of JSON.parse(raw).data.entries as Array<Record<string, unknown>>) expect(Object.keys(entry)).not.toContain("type");
        }
    });

    test("AC23 and AC24: can_open is false for Dani and true for Rina on TKT-1, and true for the IT Admin on every entry", async () => {
        await seedFixtures();

        expect(byTitle(await entriesOf(await get(`/entries?${window()}`, tokens.dani)), "Printer gudang").can_open).toBe(false);
        expect(byTitle(await entriesOf(await get(`/entries?${window()}`, tokens.rina)), "Printer gudang").can_open).toBe(true);
        expect((await entriesOf(await get(`/entries?${window()}`, tokens.a1))).every((entry) => entry.can_open)).toBe(true);
    });

    test("AC46: Z gets detail and can_open on every entry", async () => {
        await seedFixtures();

        const entries = await entriesOf(await get(`/entries?${window()}`, tokens.z));

        expect(entries).toHaveLength(5);
        expect(entries.every((entry) => entry.detail !== null && entry.can_open)).toBe(true);
    });
});

describe("the filters (BR11, AC26 to AC29, AB2, AB7)", () => {
    test("ticket AB18: Rina with the type filter procurement is 403 CALENDAR_FILTER_FORBIDDEN; S1 may use it (ticket BR41)", async () => {
        await seedFixtures();

        const refused = await get(`/entries?${window()}&type=procurement`, tokens.rina);

        expect(refused.status).toBe(403);
        expect((await bodyOf(refused)).code).toBe("CALENDAR_FILTER_FORBIDDEN");
        expect((await get(`/entries?${window()}&type=procurement`, tokens.s1)).status).toBe(200);
    });

    test("AC26 and AB2: Rina with the type filter is 403 CALENDAR_FILTER_FORBIDDEN, also when the window holds too many tickets (no ticket read first)", async () => {
        await insertAssignedTickets(people.rina, category, people.s1, 2001, at(-2), at(2), "dense-");

        const res = await get(`/entries?${window()}&type=access`, tokens.rina);

        expect(res.status).toBe(403);
        expect((await bodyOf(res)).code).toBe("CALENDAR_FILTER_FORBIDDEN");
        // The same window without the filter reaches the ticket read and is refused for its density.
        expect((await get(`/entries?${window()}`, tokens.rina)).status).toBe(422);
    }, 60_000);

    test("AC27: S1 with `mine=true` is 403; Rina with `mine=true` gets her own tickets only", async () => {
        await seedFixtures();

        const refused = await get(`/entries?${window()}&mine=true`, tokens.s1);
        expect(refused.status).toBe(403);
        expect((await bodyOf(refused)).code).toBe("CALENDAR_FILTER_FORBIDDEN");
        const mine = await entriesOf(await get(`/entries?${window()}&mine=true`, tokens.rina));
        expect(mine.map((entry) => entry.title).sort()).toEqual(["Printer gudang", "VPN putus"]);
    });

    test("the IT Staff type filter and the staff and label filters work on the wire", async () => {
        await seedFixtures();

        const typed = await entriesOf(await get(`/entries?${window()}&type=access`, tokens.s1));
        const staff = await entriesOf(await get(`/entries?${window()}&staff_id=${people.s1.person.id}`, tokens.rina));
        const done = await entriesOf(await get(`/entries?${window()}&label=done`, tokens.rina));

        expect(typed.map((entry) => entry.title)).toEqual(["Akses folder"]);
        expect(staff.map((entry) => entry.title).sort()).toEqual(["Email tidak masuk", "Ganti mouse", "Printer gudang"]);
        expect(done.map((entry) => entry.title).sort()).toEqual(["Akses folder", "Ganti mouse"]);
    });

    test("AC28 and AB7: the it-staff list has id and name only, for a Requester too", async () => {
        const res = await get("/it-staff", tokens.rina);
        const raw = await res.text();

        const items = JSON.parse(raw).data.items as Array<Record<string, unknown>>;
        const ours = items.filter((item) => [people.s1.person.id, people.s2.person.id].includes(String(item["id"])));
        expect(ours.map((item) => item["name"])).toEqual(["Budi Santoso", "Rani Pratama"]);
        expect(items.every((item) => Object.keys(item).sort().join() === "id,name")).toBe(true);
        expect(raw).not.toContain("@test.local");
    });
});

describe("the holidays and the cap on the wire (BR13, BR21)", () => {
    // A date in a year that `freeHolidayYear` found free, and a filter by the name prefix: other test files may leave rows in the
    // `holidays` table (CI run of PR #117, CODE review r5 F1).
    test("the holidays of the window are in the answer", async () => {
        const year = await freeHolidayYear();
        await prisma.holiday.create({ data: { date: new Date(`${year}-06-15T00:00:00Z`), name: `${PREFIX}Libur uji` } });

        const data = ResponseCalendarEntriesSchema.parse((await bodyOf(await get(`/entries?from=${year}-06-01&to=${year}-06-30`, tokens.rina))).data);

        expect(data.holidays.filter((holiday) => holiday.name.startsWith(PREFIX))).toEqual([{ date: `${year}-06-15`, name: `${PREFIX}Libur uji` }]);
    });

    test("a window that holds too many tickets is 422 CALENDAR_TOO_MANY_ENTRIES", async () => {
        await insertAssignedTickets(people.rina, category, people.s1, 2001, at(-2), at(2), "dense-");

        const res = await get(`/entries?${window()}`, tokens.a1);

        expect(res.status).toBe(422);
        expect((await bodyOf(res)).code).toBe("CALENDAR_TOO_MANY_ENTRIES");
    }, 60_000);
});

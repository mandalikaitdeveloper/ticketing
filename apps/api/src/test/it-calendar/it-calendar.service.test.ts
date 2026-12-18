import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import type { Category } from "@prisma/client";
import prisma from "../../config/prisma.js";
import { logger } from "../../lib/logger.js";
import { PERMISSIONS } from "../../lib/permissions.js";
import { ResponseCalendarEntriesSchema, ResponseCalendarItStaffSchema, type QueryCalendarEntriesDTO } from "../../modules/application/it-calendar/it-calendar.schema.js";
import { candidateQuery, listEntries, listItStaff, type CandidateRow } from "../../modules/application/it-calendar/it-calendar.service.js";
import { barTouchesWindow, calendarBar } from "../../modules/application/it-calendar/it-calendar.utils.js";
import { addCalendarDays } from "../../lib/calendar-date.js";
import { jakartaDayStart, jakartaToday } from "../../lib/working-time.js";
import { startSession } from "../../modules/auth/auth.service.js";
import {
    NOW, cleanupCalendar, createPerson, freeHolidayYear, insertAssignedTickets, insertCalendarTicket, seedCategory, wib, type TestPerson,
} from "./it-calendar.fixture.js";
import { addHelpers, presetKeys } from "../ticket/ticket.fixture.js";
import { Client as PgClient } from "pg";

// Fixture prefix `cal-`: cleanup deletes only these rows (persons, tickets, holidays by name).
const PREFIX = "cal-";
/** The effective keys that the service gets: the keys of one preset each (no `is_system`, so no bypass). */
const KEYS = {
    requester: presetKeys({ requester: true }),
    it_staff: presetKeys({ it_staff: true }),
    it_admin: presetKeys({ it_admin: true }),
};

let category: Category;
let rina: TestPerson;
let dani: TestPerson;
let gita: TestPerson;
let s1: TestPerson;
let s2: TestPerson;
let a1: TestPerson;

const query = (overrides: Partial<QueryCalendarEntriesDTO> = {}): QueryCalendarEntriesDTO => ({ from: "2027-01-01", to: "2027-01-31", ...overrides });
const titles = (result: { entries: Array<{ title: string }> }): string[] => result.entries.map((entry) => entry.title).sort();

/** The fixture tickets TKT-1 to TKT-9 of README → Acceptance criteria. Titles carry the fixture name. */
async function seedFixtures(): Promise<void> {
    await insertCalendarTicket(rina, category, { title: "TKT-1", status: "new", assignee: s1, priority: "medium", assigned_at: wib("2027-01-11T09:00:00"), target_at: wib("2027-01-15T17:00:00") });
    await insertCalendarTicket(dani, category, { title: "TKT-2", status: "in_progress", assignee: s1, priority: "high", started_at: wib("2027-01-05T08:00:00"), assigned_at: wib("2027-01-04T09:00:00"), target_at: wib("2027-01-08T17:00:00") });
    await insertCalendarTicket(rina, category, { title: "TKT-3", status: "waiting_requester", assignee: s2, started_at: wib("2027-01-07T09:00:00"), assigned_at: wib("2027-01-06T09:00:00"), target_at: wib("2027-01-19T17:00:00") });
    await insertCalendarTicket(dani, category, { title: "TKT-4", type: "access", status: "resolved", assignee: s2, started_at: wib("2027-01-04T10:00:00"), assigned_at: wib("2027-01-04T09:00:00"), resolved_at: wib("2027-01-06T15:00:00"), target_at: wib("2027-01-08T17:00:00") });
    await insertCalendarTicket(gita, category, { title: "TKT-5", status: "closed", assignee: s1, started_at: wib("2027-01-04T10:00:00"), assigned_at: wib("2027-01-04T09:00:00"), resolved_at: wib("2027-01-05T11:00:00"), target_at: wib("2027-01-08T17:00:00") });
    await insertCalendarTicket(rina, category, { title: "TKT-6", status: "new" });
    await insertCalendarTicket(dani, category, { title: "TKT-7", status: "rejected" });
    await insertCalendarTicket(rina, category, { title: "TKT-8", status: "cancelled" });
    await insertCalendarTicket(dani, category, { title: "TKT-9", status: "closed", assignee: s1, assigned_at: wib("2027-01-04T09:00:00"), target_at: wib("2027-01-08T17:00:00") });
}

beforeEach(async () => {
    category = await seedCategory();
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}gudang` });
    gita = await createPerson(PREFIX, "gita", { name: "Gita", departmentSlug: null });
    s1 = await createPerson(PREFIX, "s1", { name: "Rani Pratama", departmentSlug: null, keys: { it_staff: true } });
    s2 = await createPerson(PREFIX, "s2", { name: "Budi Santoso", departmentSlug: null, keys: { it_staff: true } });
    a1 = await createPerson(PREFIX, "a1", { name: "Admin Satu", departmentSlug: null, keys: { it_admin: true } });
});
afterEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
    await cleanupCalendar(PREFIX);
});

describe("listEntries: helpers (AC103, AB21, BR46)", () => {
    const teamTicket = async (title: string, helpers: TestPerson[]) => {
        const ticket = await insertCalendarTicket(rina, category, {
            title, status: "in_progress", assignee: s1, priority: "high",
            started_at: wib("2027-01-05T08:00:00"), assigned_at: wib("2027-01-04T09:00:00"), target_at: wib("2027-01-08T17:00:00"),
        });
        await addHelpers(ticket, ...helpers);
        return ticket;
    };

    test("AC103: one entry per ticket; it lists the helpers sorted by name and keeps the PIC as the owner of the bar", async () => {
        await teamTicket("TKT-H1", [s2, a1]);
        await teamTicket("TKT-H2", []);

        const result = await listEntries(a1.sub, KEYS.it_admin, query(), NOW);

        expect(ResponseCalendarEntriesSchema.safeParse(result).success).toBe(true);
        const byTitle = new Map(result.entries.map((entry) => [entry.title, entry]));
        expect(result.entries).toHaveLength(2);
        expect(byTitle.get("TKT-H1")?.assignee).toEqual({ id: s1.person.id, name: "Rani Pratama" });
        expect(byTitle.get("TKT-H1")?.helpers).toEqual([{ id: a1.person.id, name: "Admin Satu" }, { id: s2.person.id, name: "Budi Santoso" }]);
        expect(byTitle.get("TKT-H2")?.helpers).toEqual([]);
    });

    test("AC103: the staff filter returns the ticket for a helper and for the PIC, and not for another person", async () => {
        await teamTicket("TKT-H1", [s2]);

        const asHelper = await listEntries(rina.sub, KEYS.requester, query({ staff_id: s2.person.id }), NOW);
        const asPic = await listEntries(rina.sub, KEYS.requester, query({ staff_id: s1.person.id }), NOW);
        const other = await listEntries(rina.sub, KEYS.requester, query({ staff_id: a1.person.id }), NOW);

        expect(titles(asHelper)).toEqual(["TKT-H1"]);
        expect(titles(asPic)).toEqual(["TKT-H1"]);
        expect(other.entries).toEqual([]);
        expect(asHelper.entries[0]?.assignee.id).toBe(s1.person.id);
    });

    test("AC103: a ticket with two helpers matching no filter twice: the staff filter of the PIC gives one entry", async () => {
        await teamTicket("TKT-H1", [s2, a1]);

        const result = await listEntries(rina.sub, KEYS.requester, query({ staff_id: s1.person.id }), NOW);

        expect(result.entries).toHaveLength(1);
    });

    test("AB21: can_open follows the team: a helper with the read-assigned key opens the ticket; another IT Staff and a Requester of another person do not", async () => {
        await teamTicket("TKT-H1", [s2]);
        const outsider = await createPerson(PREFIX, "outsider", { name: "Outsider", departmentSlug: null, keys: { it_staff: true } });

        const asHelper = await listEntries(s2.sub, KEYS.it_staff, query(), NOW);
        const asOutsider = await listEntries(outsider.sub, KEYS.it_staff, query(), NOW);
        const asDani = await listEntries(dani.sub, KEYS.requester, query(), NOW);

        expect(asHelper.entries[0]).toMatchObject({ can_open: true });
        expect(asOutsider.entries[0]).toMatchObject({ can_open: false });
        expect(asDani.entries[0]).toMatchObject({ can_open: false, detail: null });
        expect(asDani.entries[0]?.helpers).toEqual([{ id: s2.person.id, name: "Budi Santoso" }]);
    });

    test("D09: the helpers of every entry come from one batched read, not one per entry", async () => {
        for (let index = 1; index <= 6; index += 1) await teamTicket(`TKT-H${index}`, [s2]);
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
            return (original as (...a: unknown[]) => unknown).apply(this, args);
        } as never);

        try {
            const result = await listEntries(a1.sub, KEYS.it_admin, query(), NOW);

            expect(result.entries).toHaveLength(6);
            expect(statements.filter((sql) => /FROM ticket_helpers h JOIN persons/.test(sql))).toHaveLength(1);
        } finally {
            spy.mockRestore();
        }
    });
});

describe("listEntries: labels, bars, and the window (BR3 to BR8)", () => {
    test("AC4 and AC5: A1 reads January and gets TKT-1 to TKT-5 only, with the label of the fixture table", async () => {
        await seedFixtures();

        const result = await listEntries(a1.sub, KEYS.it_admin, query(), NOW);

        expect(ResponseCalendarEntriesSchema.safeParse(result).success).toBe(true);
        expect(titles(result)).toEqual(["TKT-1", "TKT-2", "TKT-3", "TKT-4", "TKT-5"]);
        const byTitle = new Map(result.entries.map((entry) => [entry.title, entry]));
        expect(byTitle.get("TKT-1")).toMatchObject({ label: "scheduled", start_date: "2027-01-11", end_date: "2027-01-15" });
        expect(byTitle.get("TKT-2")).toMatchObject({ label: "in_progress", start_date: "2027-01-05", end_date: "2027-01-13" });
        expect(byTitle.get("TKT-3")).toMatchObject({ label: "waiting_requester", start_date: "2027-01-07", end_date: "2027-01-19" });
        expect(byTitle.get("TKT-4")).toMatchObject({ label: "done", start_date: "2027-01-04", end_date: "2027-01-06" });
        expect(byTitle.get("TKT-5")).toMatchObject({ label: "done", start_date: "2027-01-04", end_date: "2027-01-05" });
    });

    test("AC17: the window 11 to 17 Jan keeps TKT-1 to TKT-3 and drops TKT-4 and TKT-5", async () => {
        await seedFixtures();

        const result = await listEntries(a1.sub, KEYS.it_admin, query({ from: "2027-01-11", to: "2027-01-17" }), NOW);

        expect(titles(result)).toEqual(["TKT-1", "TKT-2", "TKT-3"]);
    });

    test("an entry reads the current name of the assignee and the department 'Tanpa departemen' as null (AC22, AC44)", async () => {
        await seedFixtures();
        await prisma.person.update({ where: { id: s1.person.id }, data: { name: "Rani P." } });

        const result = await listEntries(a1.sub, KEYS.it_admin, query(), NOW);

        const byTitle = new Map(result.entries.map((entry) => [entry.title, entry]));
        expect(byTitle.get("TKT-1")?.assignee).toEqual({ id: s1.person.id, name: "Rani P." });
        expect(byTitle.get("TKT-1")?.department).toEqual({ slug: `${PREFIX}gudang`, display_name: "Gudang" });
        expect(byTitle.get("TKT-5")?.department).toBeNull();
    });

    test("AC13: a reopened and resolved-again ticket is `done` with the bar 4 to 8 Jan", async () => {
        const ticket = await insertCalendarTicket(rina, category, {
            title: "TKT-13", status: "resolved", assignee: s1, assigned_at: wib("2027-01-04T09:00:00"), started_at: wib("2027-01-04T10:00:00"),
            resolved_at: wib("2027-01-08T16:00:00"),
        });
        const later: Array<{ type: "resolved" | "reopened" | "started"; at: string }> = [
            { type: "resolved", at: "2027-01-05T11:00:00" }, { type: "reopened", at: "2027-01-07T09:00:00" },
            { type: "started", at: "2027-01-07T09:30:00" }, { type: "resolved", at: "2027-01-08T16:00:00" },
        ];
        let version = 10;
        for (const row of later) {
            version += 1;
            await prisma.ticketChange.create({ data: { ticket_number: ticket.number, type: row.type, version, actor_id: s1.person.id, after: {}, created_at: wib(row.at) } });
        }

        const result = await listEntries(a1.sub, KEYS.it_admin, query(), NOW);

        const entry = result.entries.find((item) => item.title === "TKT-13");
        expect(entry).toMatchObject({ label: "done", start_date: "2027-01-04", end_date: "2027-01-08" });
    });

    test("AC44: S1 is renamed in ERP and logs in again: the bar of TKT-1 shows the new name", async () => {
        await seedFixtures();
        await startSession({
            sub: s1.sub, sid: `${PREFIX}sid-${crypto.randomUUID()}`, email: s1.person.email, name: "Rani P.", is_system: false,
            division: `${PREFIX}gudang`, position: "staff", permissions: [PERMISSIONS.ticketing.ticketWork], id_token: "t",
        }, { ip: "127.0.0.1", userAgent: "bun-test" });

        const result = await listEntries(a1.sub, KEYS.it_admin, query(), NOW);

        const entry = result.entries.find((item) => item.title === "TKT-1");
        expect(entry?.assignee).toEqual({ id: s1.person.id, name: "Rani P." });
    });

    test("AC7: a reassign moves the start of a scheduled bar to the latest assignment and shows the new name", async () => {
        await insertCalendarTicket(rina, category, {
            title: "TKT-10", status: "new", assignee: s2, assigned_at: wib("2027-01-11T09:00:00"), reassigned_at: wib("2027-01-12T14:00:00"), target_at: wib("2027-01-15T17:00:00"),
        });

        const [entry] = (await listEntries(a1.sub, KEYS.it_admin, query(), NOW)).entries;

        expect(entry).toMatchObject({ start_date: "2027-01-12", end_date: "2027-01-15", assignee: { name: "Budi Santoso" } });
    });

    test("AC14: a start at 23:30 Jakarta time (16:30 UTC) stays on its own day, one at 00:30 Jakarta time moves to the next day", async () => {
        await insertCalendarTicket(rina, category, { title: "TKT-14", status: "in_progress", assignee: s1, started_at: new Date("2027-01-05T16:30:00Z"), target_at: wib("2027-01-15T17:00:00") });
        await insertCalendarTicket(rina, category, { title: "TKT-15", status: "in_progress", assignee: s1, started_at: new Date("2027-01-05T17:30:00Z"), target_at: wib("2027-01-15T17:00:00") });

        const result = await listEntries(a1.sub, KEYS.it_admin, query(), NOW);

        const byTitle = new Map(result.entries.map((entry) => [entry.title, entry]));
        expect(byTitle.get("TKT-14")?.start_date).toBe("2027-01-05");
        expect(byTitle.get("TKT-15")?.start_date).toBe("2027-01-06");
    });

    test("a bar that ends on the first day of the window, or starts on the last day, shows (the edges of the Jakarta day)", async () => {
        await insertCalendarTicket(rina, category, { title: "ends-first-day", status: "resolved", assignee: s1, started_at: wib("2026-12-30T10:00:00"), resolved_at: wib("2027-01-01T00:00:00"), target_at: wib("2027-01-05T17:00:00") });
        await insertCalendarTicket(rina, category, { title: "starts-last-day", status: "in_progress", assignee: s1, started_at: wib("2027-01-31T23:59:59"), target_at: wib("2027-02-05T17:00:00") });
        await insertCalendarTicket(rina, category, { title: "ends-day-before", status: "resolved", assignee: s1, started_at: wib("2026-12-30T10:00:00"), resolved_at: wib("2026-12-31T23:59:59"), target_at: wib("2027-01-05T17:00:00") });
        await insertCalendarTicket(rina, category, { title: "starts-day-after", status: "in_progress", assignee: s1, started_at: wib("2027-02-01T00:00:00"), target_at: wib("2027-02-05T17:00:00") });

        const result = await listEntries(a1.sub, KEYS.it_admin, query(), NOW);

        expect(titles(result)).toEqual(["ends-first-day", "starts-last-day"]);
    });
});

describe("listEntries: the viewer filter (BR9, BR10)", () => {
    test("AC18 and AC19: Dani gets detail null and can_open false on the ticket of Rina, and a filled detail on his own", async () => {
        await seedFixtures();

        const result = await listEntries(dani.sub, KEYS.requester, query(), NOW);

        const byTitle = new Map(result.entries.map((entry) => [entry.title, entry]));
        expect(byTitle.get("TKT-1")).toMatchObject({ detail: null, can_open: false });
        expect(byTitle.get("TKT-2")).toMatchObject({ can_open: true, detail: { priority: "high", is_overdue: true } });
        expect(byTitle.get("TKT-2")?.detail?.number).toBeGreaterThan(0);
    });

    test("Rina opens her own ticket: detail filled and can_open true, with is_overdue false on TKT-1", async () => {
        await seedFixtures();

        const entry = (await listEntries(rina.sub, KEYS.requester, query(), NOW)).entries.find((item) => item.title === "TKT-1");

        expect(entry).toMatchObject({ can_open: true, detail: { priority: "medium", is_overdue: false } });
    });

    test("AC20: IT Staff S1 gets a filled detail on every entry; can_open follows the assignee (A1)", async () => {
        await seedFixtures();

        const result = await listEntries(s1.sub, KEYS.it_staff, query(), NOW);

        expect(result.entries.every((entry) => entry.detail !== null)).toBe(true);
        const byTitle = new Map(result.entries.map((entry) => [entry.title, entry]));
        expect(byTitle.get("TKT-1")?.can_open).toBe(true);
        expect(byTitle.get("TKT-3")?.can_open).toBe(false);
    });

    test("AC46: the IT Admin gets detail and can_open on every entry", async () => {
        await seedFixtures();

        const result = await listEntries(a1.sub, KEYS.it_admin, query(), NOW);

        expect(result.entries.every((entry) => entry.detail !== null && entry.can_open)).toBe(true);
    });

    test("AC21: no entry has a type, a description, a requester, or a target; the title is stored as typed", async () => {
        await seedFixtures();

        for (const [sub, role] of [[dani.sub, KEYS.requester], [rina.sub, KEYS.requester], [s1.sub, KEYS.it_staff], [a1.sub, KEYS.it_admin]] as const) {
            const result = await listEntries(sub, role, query(), NOW);
            for (const entry of result.entries) {
                expect(Object.keys(entry).sort()).toEqual(["assignee", "can_open", "department", "detail", "end_date", "helpers", "label", "start_date", "title"]);
            }
            expect(result.entries.find((entry) => entry.title === "TKT-4")).toBeDefined();
        }
    });

    test("A3: a resolve after the target carries the late mark for a viewer with a detail", async () => {
        await insertCalendarTicket(rina, category, { title: "late-done", status: "resolved", assignee: s1, started_at: wib("2027-01-04T10:00:00"), resolved_at: wib("2027-01-09T10:00:00"), target_at: wib("2027-01-08T17:00:00") });

        const [entry] = (await listEntries(a1.sub, KEYS.it_admin, query(), NOW)).entries;

        expect(entry?.detail?.is_overdue).toBe(true);
    });
});

describe("listEntries: the filters (BR11)", () => {
    test("AC25: the IT Staff filters the type `access` and gets TKT-4 only", async () => {
        await seedFixtures();

        expect(titles(await listEntries(s1.sub, KEYS.it_staff, query({ type: "access" }), NOW))).toEqual(["TKT-4"]);
    });

    test("AC27: Rina with `mine` gets TKT-1 and TKT-3", async () => {
        await seedFixtures();

        expect(titles(await listEntries(rina.sub, KEYS.requester, query({ mine: true }), NOW))).toEqual(["TKT-1", "TKT-3"]);
    });

    test("AC28: `staff_id` of S1 keeps the bars of S1; an id with no assigned ticket in the window gives an empty answer", async () => {
        await seedFixtures();

        expect(titles(await listEntries(rina.sub, KEYS.requester, query({ staff_id: s1.person.id }), NOW))).toEqual(["TKT-1", "TKT-2", "TKT-5"]);
        expect((await listEntries(rina.sub, KEYS.requester, query({ staff_id: gita.person.id }), NOW)).entries).toEqual([]);
    });

    test("AC28: `staff_id` filters by the assignee only, so a former IT Staff (no `ticket:work` key) who holds an open ticket shows it", async () => {
        const former = await createPerson(PREFIX, "former", { name: "Mantan Staf", departmentSlug: null, keys: { requester: true } });
        await insertCalendarTicket(rina, category, { title: "TKT-F", status: "in_progress", assignee: former, priority: "medium", started_at: wib("2027-01-05T08:00:00"), assigned_at: wib("2027-01-04T09:00:00"), target_at: wib("2027-01-08T17:00:00") });

        expect(titles(await listEntries(rina.sub, KEYS.requester, query({ staff_id: former.person.id }), NOW))).toEqual(["TKT-F"]);
        expect((await listItStaff(rina.sub)).items.map((item) => item.id)).not.toContain(former.person.id);
    });

    test("AC29: the label `done` keeps TKT-4 and TKT-5; each other label keeps its own tickets", async () => {
        await seedFixtures();

        expect(titles(await listEntries(rina.sub, KEYS.requester, query({ label: "done" }), NOW))).toEqual(["TKT-4", "TKT-5"]);
        expect(titles(await listEntries(rina.sub, KEYS.requester, query({ label: "scheduled" }), NOW))).toEqual(["TKT-1"]);
        expect(titles(await listEntries(rina.sub, KEYS.requester, query({ label: "in_progress" }), NOW))).toEqual(["TKT-2"]);
        expect(titles(await listEntries(rina.sub, KEYS.requester, query({ label: "waiting_requester" }), NOW))).toEqual(["TKT-3"]);
    });

    test("AB2, AC26: a Requester with the type filter, and the IT team with `mine=true`, get 403 CALENDAR_FILTER_FORBIDDEN before any ticket read", async () => {
        await seedFixtures();

        await expect(listEntries(rina.sub, KEYS.requester, query({ type: "access" }), NOW)).rejects.toMatchObject({ statusCode: 403, code: "CALENDAR_FILTER_FORBIDDEN" });
        await expect(listEntries(s1.sub, KEYS.it_staff, query({ mine: true }), NOW)).rejects.toMatchObject({ statusCode: 403, code: "CALENDAR_FILTER_FORBIDDEN" });
        await expect(listEntries(a1.sub, KEYS.it_admin, query({ mine: true }), NOW)).rejects.toMatchObject({ statusCode: 403, code: "CALENDAR_FILTER_FORBIDDEN" });
        // `mine=false` is not a filter.
        await expect(listEntries(a1.sub, KEYS.it_admin, query({ mine: false }), NOW)).resolves.toBeDefined();
    });

    test("a session without a person row gets 403", async () => {
        await expect(listEntries(`${PREFIX}nobody`, KEYS.requester, query(), NOW)).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
        await expect(listItStaff(`${PREFIX}nobody`)).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
    });
});

describe("listEntries: holidays (BR13)", () => {
    // The `holidays` table has a calendar date as its key and no owner, so other test files may leave rows in it. This test takes its dates in
    // a year that `freeHolidayYear` found free, and checks its own rows by the name prefix (CI run of PR #117, CODE review r5 F1).
    test("AC32 data side: the holidays of the window are in the answer, ordered by date, with their names", async () => {
        const year = await freeHolidayYear();
        const foreignDate = new Date(`${year}-06-26T00:00:00Z`);
        await prisma.holiday.createMany({
            data: [
                { date: new Date(`${year}-06-25T00:00:00Z`), name: `${PREFIX}Natal` },
                { date: new Date(`${year}-06-24T00:00:00Z`), name: `${PREFIX}Cuti Bersama` },
                { date: new Date(`${year}-07-01T00:00:00Z`), name: `${PREFIX}Tahun Baru` },
                { date: foreignDate, name: "foreign holiday of another test" },
            ],
        });

        try {
            const result = await listEntries(rina.sub, KEYS.requester, query({ from: `${year}-06-01`, to: `${year}-06-30` }), NOW);

            // The row of 1 Jul is outside the window. The foreign row of 26 Jun is inside it and shows: the read lists every holiday of the window.
            expect(result.holidays.filter((holiday) => holiday.name.startsWith(PREFIX))).toEqual([
                { date: `${year}-06-24`, name: `${PREFIX}Cuti Bersama` },
                { date: `${year}-06-25`, name: `${PREFIX}Natal` },
            ]);
            expect(result.holidays.map((holiday) => holiday.date)).toContain(`${year}-06-26`);
        } finally {
            // The date was free before this test, so the row at `foreignDate` is the one inserted above.
            await prisma.holiday.deleteMany({ where: { date: foreignDate } });
        }
    });
});

describe("freeHolidayYear (the fixture of the holiday tests)", () => {
    test("skips a year whose June or 1 July holds a holiday row, so an insert never meets a foreign key", async () => {
        const first = await freeHolidayYear();
        await prisma.holiday.create({ data: { date: new Date(`${first}-07-01T00:00:00Z`), name: `${PREFIX}occupied` } });

        expect(await freeHolidayYear()).toBe(first + 1);
    });
});

describe("listEntries: the cap (BR21, AB8)", () => {
    test("AC41: 2 001 candidates give 422 CALENDAR_TOO_MANY_ENTRIES", async () => {
        await insertAssignedTickets(rina, category, s1, 2001, wib("2027-01-11T09:00:00"), wib("2027-01-15T17:00:00"), "cap-");

        await expect(listEntries(a1.sub, KEYS.it_admin, query(), NOW)).rejects.toMatchObject({ statusCode: 422, code: "CALENDAR_TOO_MANY_ENTRIES" });
    }, 60_000);

    test("AC42: 2 000 entries give 200 with 2 000 entries", async () => {
        await insertAssignedTickets(rina, category, s1, 2000, wib("2027-01-11T09:00:00"), wib("2027-01-15T17:00:00"), "cap-");

        const result = await listEntries(a1.sub, KEYS.it_admin, query(), NOW);

        expect(result.entries).toHaveLength(2000);
    }, 60_000);

    test("the cap counts the filtered candidates: a filter that leaves few rows is not refused", async () => {
        await insertAssignedTickets(rina, category, s1, 2001, wib("2027-01-11T09:00:00"), wib("2027-01-15T17:00:00"), "cap-");
        await insertCalendarTicket(dani, category, { title: "other-staff", status: "new", assignee: s2, assigned_at: wib("2027-01-11T09:00:00"), target_at: wib("2027-01-15T17:00:00") });

        const result = await listEntries(a1.sub, KEYS.it_admin, query({ staff_id: s2.person.id }), NOW);

        expect(titles(result)).toEqual(["other-staff"]);
    }, 60_000);
});

describe("listEntries: no assumption about created_at (CODE review r2 F1)", () => {
    test("a ticket whose history precedes its created_at (a backfill) still shows: no constraint orders the two", async () => {
        const ticket = await insertCalendarTicket(rina, category, { title: "backfilled", status: "in_progress", assignee: s1, started_at: wib("2027-01-05T09:00:00"), target_at: wib("2027-01-20T17:00:00") });

        await prisma.ticket.update({ where: { number: ticket.number }, data: { created_at: wib("2027-02-10T09:00:00") } });

        expect(titles(await listEntries(a1.sub, KEYS.it_admin, query(), NOW))).toEqual(["backfilled"]);
    });

    test("a ticket created before the window and resolved inside it still shows (the bound does not cut a long bar)", async () => {
        await insertCalendarTicket(rina, category, { title: "long-bar", status: "resolved", assignee: s1, started_at: wib("2026-11-02T09:00:00"), resolved_at: wib("2027-01-20T09:00:00"), target_at: wib("2027-01-10T17:00:00") });

        expect(titles(await listEntries(a1.sub, KEYS.it_admin, query({ from: "2027-01-15", to: "2027-01-25" }), NOW))).toEqual(["long-bar"]);
    });
});

// ---- Planned start (ADR 0024 decision 6, assignment BR29, BR34, BR35, AC84, AC85, AC91, AB21, N5) ----
describe("listEntries: the planned start", () => {
    const planned = (overrides: Partial<Parameters<typeof insertCalendarTicket>[2]> = {}) =>
        insertCalendarTicket(rina, category, {
            title: "PLANNED", status: "new", assignee: s1, assigned_at: wib("2027-01-11T09:00:00"),
            planned_start_at: wib("2027-01-12T13:00:00"), target_at: wib("2027-01-13T17:00:00"), ...overrides,
        });
    const titlesIn = async (from: string, to: string, keys = KEYS.it_admin, sub = a1.sub) => titles(await listEntries(sub, keys, query({ from, to }), NOW));

    test("AC84: assigned on 11 Jan for work on 12 and 13 Jan, the window of 11 Jan alone gives no bar and 12 to 13 Jan gives it", async () => {
        await planned();

        expect(await titlesIn("2027-01-11", "2027-01-11")).toEqual([]);
        const inside = (await listEntries(a1.sub, KEYS.it_admin, query({ from: "2027-01-12", to: "2027-01-13" }), NOW)).entries;
        expect(inside).toHaveLength(1);
        expect(inside[0]).toMatchObject({ title: "PLANNED", label: "scheduled", start_date: "2027-01-12", end_date: "2027-01-13" });
        expect(await titlesIn("2027-01-12", "2027-01-12")).toEqual(["PLANNED"]);
        expect(await titlesIn("2027-01-13", "2027-01-13")).toEqual(["PLANNED"]);
    });

    test("AC85, BR35: the staff member starts on 11 Jan for a plan of 12 Jan: the bar starts on 11 Jan", async () => {
        await planned({ status: "in_progress", started_at: wib("2027-01-11T09:30:00") });

        const [entry] = (await listEntries(a1.sub, KEYS.it_admin, query({ from: "2027-01-11", to: "2027-01-11" }), NOW)).entries;

        expect(entry).toMatchObject({ title: "PLANNED", label: "in_progress", start_date: "2027-01-11", end_date: "2027-01-13" });
    });

    test("AC91, BR34: an older assignment with no planned start has its bar start on the assignment day", async () => {
        await insertCalendarTicket(rina, category, { title: "OLDER", status: "new", assignee: s1, assigned_at: wib("2027-01-11T09:00:00"), target_at: wib("2027-01-13T17:00:00") });

        const [entry] = (await listEntries(a1.sub, KEYS.it_admin, query({ from: "2027-01-11", to: "2027-01-11" }), NOW)).entries;

        expect(entry).toMatchObject({ title: "OLDER", label: "scheduled", start_date: "2027-01-11" });
    });

    test("a reassign after the plan does not move the planned day (the planned start comes first)", async () => {
        await planned({ reassigned_at: wib("2027-01-11T15:00:00") });

        const [entry] = (await listEntries(a1.sub, KEYS.it_admin, query(), NOW)).entries;

        expect(entry?.start_date).toBe("2027-01-12");
    });

    test("a planned start that is after the window end never shows, and a ticket planned before the window with a target inside still shows", async () => {
        await planned({ title: "LATER", planned_start_at: wib("2027-01-20T09:00:00"), target_at: wib("2027-01-22T17:00:00") });
        await planned({ title: "ENDS-INSIDE", planned_start_at: wib("2027-01-05T09:00:00"), target_at: wib("2027-01-18T17:00:00"), assigned_at: wib("2027-01-04T09:00:00") });

        expect(await titlesIn("2027-01-14", "2027-01-19")).toEqual(["ENDS-INSIDE"]);
    });

    test("N5: the SQL bar start and the pure bar agree for a planned start before, inside, and after the window", async () => {
        await planned({ title: "N5", planned_start_at: wib("2027-01-14T10:00:00"), target_at: wib("2027-01-20T17:00:00") });
        // The expectation comes from the fixture facts, never from the SQL row (CODE review r1 F1): the bar runs from the planned
        // day 2027-01-14 to the target day 2027-01-20. Each window below either overlaps that bar (shows) or not (hidden).
        const windows = [
            ["2027-01-01", "2027-01-13", false], ["2027-01-12", "2027-01-16", true], ["2027-01-14", "2027-01-14", true], ["2027-01-16", "2027-01-25", true],
            ["2027-01-25", "2027-01-31", false],
        ] as const;

        for (const [from, to, shows] of windows) {
            const rows = await prisma.$queryRaw<Array<CandidateRow & { bar_start: Date }>>(candidateQuery({
                from_start: jakartaDayStart(from), to_end: jakartaDayStart(addCalendarDays(to, 1)), today_reaches_window: jakartaToday(NOW) >= from,
                statuses: ["new"], staff_id: s1.person.id,
            }));
            const row = rows.find((item) => item.title === "N5");

            // The SQL filter is a superset of the entries: it never drops a bar that must show.
            if (shows) expect(row).toBeDefined();
            if (row !== undefined) {
                expect(jakartaToday(row.bar_start)).toBe("2027-01-14");
                const bar = calendarBar({ ...row, assigned: true }, NOW);
                expect(bar).toMatchObject({ start_date: "2027-01-14", end_date: "2027-01-20" });
                expect(bar !== null && barTouchesWindow(bar, from, to)).toBe(shows);
            }
            const entries = (await listEntries(a1.sub, KEYS.it_admin, query({ from, to }), NOW)).entries.filter((entry) => entry.title === "N5");
            expect(entries.length).toBe(shows ? 1 : 0);
        }
    });

    test("AB21: a Requester viewer of another person's scheduled ticket gets can_open false and detail null, and the entry names no start time", async () => {
        await planned();

        const result = await listEntries(dani.sub, KEYS.requester, query({ from: "2027-01-12", to: "2027-01-13" }), NOW);

        expect(ResponseCalendarEntriesSchema.safeParse(result).success).toBe(true);
        expect(result.entries).toHaveLength(1);
        expect(result.entries[0]).toMatchObject({ title: "PLANNED", can_open: false, detail: null });
        expect(Object.keys(result.entries[0]!).sort()).toEqual(["assignee", "can_open", "department", "detail", "end_date", "helpers", "label", "start_date", "title"]);
        expect(JSON.stringify(result)).not.toContain("planned_start_at");
    });

    test("the owner of the scheduled ticket keeps can_open true and a filled detail", async () => {
        await planned();

        const [entry] = (await listEntries(rina.sub, KEYS.requester, query({ from: "2027-01-12", to: "2027-01-13" }), NOW)).entries;

        expect(entry).toMatchObject({ can_open: true, detail: { priority: "medium", is_overdue: false } });
    });
});

describe("listItStaff: the ceiling (CODE review r1 F1, BR11)", () => {
    const bulkStaff = (count: number) =>
        prisma.person.createMany({
            data: Array.from({ length: count }, (_, index) => ({
                sub: `${PREFIX}bulk-${index}`, email: `${PREFIX}bulk-${index}@test.local`, name: `Bulk ${String(index).padStart(4, "0")}`, is_system: false,
                last_login_at: new Date(),
            })),
        }).then(async () => {
            // The IT Staff list holds the persons with `ticket:work` (rbac BR10): one key row per bulk person.
            const bulk = await prisma.person.findMany({ where: { sub: { startsWith: `${PREFIX}bulk-` } }, select: { id: true } });
            await prisma.personPermission.createMany({ data: bulk.map((row) => ({ person_id: row.id, permission_key: PERMISSIONS.ticketing.ticketWork })) });
        });

    test("more than 200 IT Staff are all listed (no silent cut at 200)", async () => {
        await bulkStaff(201);

        const result = await listItStaff(rina.sub);

        expect(result.items.filter((item) => item.name.startsWith("Bulk "))).toHaveLength(201);
    });

    // Count only the ceiling warning: other tests of the same process also log warnings through the shared logger.
    const ceilingWarnings = (warn: { mock: { calls: unknown[][] } }): number =>
        warn.mock.calls.filter((call) => String(call[0]).includes("reached its ceiling")).length;

    test("exactly 1 000 IT Staff are all listed and no warning is logged", async () => {
        // The persons of `beforeEach` (S1, S2) already hold the key, so the bulk fills the table up to exactly 1 000 holders.
        const workHolders = { permissions: { some: { permission_key: PERMISSIONS.ticketing.ticketWork } } };
        await bulkStaff(1000 - (await prisma.person.count({ where: workHolders })));
        expect(await prisma.person.count({ where: workHolders })).toBe(1000);
        const warn = spyOn(logger, "warn").mockImplementation(() => logger);

        try {
            const result = await listItStaff(rina.sub);

            expect(result.items).toHaveLength(1000);
            expect(ceilingWarnings(warn)).toBe(0);
        } finally {
            warn.mockRestore();
        }
    }, 60_000);

    test("at the ceiling of 1 000 the list is cut and a warning is logged, never a silent cut", async () => {
        await bulkStaff(1001);
        const warn = spyOn(logger, "warn").mockImplementation(() => logger);

        try {
            const result = await listItStaff(rina.sub);

            expect(result.items).toHaveLength(1000);
            expect(ceilingWarnings(warn)).toBe(1);
        } finally {
            warn.mockRestore();
        }
    }, 60_000);
});

describe("listItStaff (BR11, A4, AB7)", () => {
    test("A4 and AB7: every person with the IT Staff key is listed by name, with id and name only, also without a bar", async () => {
        await seedFixtures();

        const result = await listItStaff(rina.sub);

        expect(ResponseCalendarItStaffSchema.safeParse(result).success).toBe(true);
        const mine = result.items.filter((item) => [s1.person.id, s2.person.id].includes(item.id));
        expect(mine).toEqual([{ id: s1.person.id, name: "Rani Pratama" }, { id: s2.person.id, name: "Budi Santoso" }].sort((left, right) => left.name.localeCompare(right.name)));
        expect(result.items.every((item) => Object.keys(item).sort().join() === "id,name")).toBe(true);
        expect(result.items.map((item) => item.id)).not.toContain(rina.person.id);
        expect(result.items.map((item) => item.id)).not.toContain(a1.person.id);
    });
});

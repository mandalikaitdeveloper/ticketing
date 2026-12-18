import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { listPersons } from "../../../modules/application/department/person/person.service.js";
import { ResponseTicketDashboardWorkloadSchema } from "../../../modules/application/ticket/dashboard/dashboard.schema.js";
import { readWorkload } from "../../../modules/application/ticket/dashboard/dashboard.service.js";
import prisma from "../../../config/prisma.js";
import { addHelpers, cleanupTickets, createPerson } from "../ticket.fixture.js";
import { insertAssigned, jakarta, NOW, recordStatements, seedCast, seedReadmeTickets, type Cast } from "./dashboard.fixture.js";

// Fixture prefix `dwl-`: cleanup deletes only these rows. The numbers of the fixtures start at 880000 (dashboard.fixture.ts).
const PREFIX = "dwl-";

let cast: Cast;

beforeEach(async () => {
    cast = await seedCast(PREFIX);
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
});

type Result = Awaited<ReturnType<typeof readWorkload>>;
const summary = (result: Result) => result.items.map((item) => [item.person.name, item.open_count, item.late_count, item.is_it_staff]);

describe("readWorkload: helpers (AC104, A16, BR45)", () => {
    test("AC104: a helper counts the open ticket in open_count and not in late_count; the PIC keeps both counts", async () => {
        const late = await insertAssigned(cast, 201, "in_progress", cast.s1, jakarta("2027-01-15T10:00"));
        await addHelpers(late, cast.s2);

        const result = await readWorkload(NOW);

        expect(summary(result)).toEqual([
            ["Staf S1", 1, 1, true],
            ["Staf S2", 1, 0, true],
            ["Staf S3", 0, 0, true],
        ]);
    });

    test("AC104: a person who is a PIC of one ticket and a helper of another counts both once, and a closed ticket counts for nobody", async () => {
        const first = await insertAssigned(cast, 202, "in_progress", cast.s1, jakarta("2027-01-25T10:00"));
        const second = await insertAssigned(cast, 203, "new", cast.s2, jakarta("2027-01-25T10:00"));
        const closed = await insertAssigned(cast, 204, "closed", cast.s2, jakarta("2027-01-20T10:00"), {
            resolved_at: jakarta("2027-01-19T10:00"), close_allowed_at: jakarta("2027-01-26T10:00"),
        });
        await addHelpers(first, cast.s2, cast.s3);
        await addHelpers(second, cast.s1);
        await addHelpers(closed, cast.s1);

        const result = await readWorkload(NOW);

        expect(summary(result)).toEqual([
            ["Staf S1", 2, 0, true],
            ["Staf S2", 2, 0, true],
            ["Staf S3", 1, 0, true],
        ]);
    });

    test("A16: a former IT Staff who is a helper of an open ticket stays in the list with is_it_staff false; a closed ticket removes the row", async () => {
        const open = await insertAssigned(cast, 205, "in_progress", cast.s1, jakarta("2027-01-25T10:00"));
        await addHelpers(open, cast.budi);

        const result = await readWorkload(NOW);

        expect(summary(result)).toContainEqual(["Budi", 1, 0, false]);
        await prisma.ticket.update({ where: { number: open.number }, data: { status: "closed", resolved_at: jakarta("2027-01-19T10:00"), close_allowed_at: jakarta("2027-01-26T10:00") } });
        expect(summary(await readWorkload(NOW)).map((row) => row[0])).not.toContain("Budi");
    });

    test("D09: the workload is still one statement with helpers", async () => {
        const open = await insertAssigned(cast, 206, "in_progress", cast.s1, jakarta("2027-01-25T10:00"));
        await addHelpers(open, cast.s2, cast.s3);

        const { statements } = await recordStatements(() => readWorkload(NOW));

        expect(statements).toHaveLength(1);
    });
});

describe("readWorkload: the README fixtures (BR6, BR7)", () => {
    beforeEach(async () => {
        await seedReadmeTickets(cast);
    });

    test("AC10: rows are Staf S2 3/1, Staf S1 2/1, Budi 1/0 not IT Staff, Staf S3 0/0", async () => {
        const result = await readWorkload(NOW);

        expect(summary(result)).toEqual([
            ["Staf S2", 3, 1, true],
            ["Staf S1", 2, 1, true],
            ["Budi", 1, 0, false],
            ["Staf S3", 0, 0, true],
        ]);
        expect(result.items[0]?.person.id).toBe(cast.s2.person.id);
    });

    test("AC11: Citra has no row: no IT Staff key and her only ticket is closed", async () => {
        const result = await readWorkload(NOW);

        expect(result.items.map((item) => item.person.id)).not.toContain(cast.citra.person.id);
    });

    test("the requester of the tickets has no row: the read counts the assignee, never the requester", async () => {
        const result = await readWorkload(NOW);

        expect(result.items.map((item) => item.person.id)).not.toContain(cast.requester.person.id);
    });

    test("a ticket that becomes late as time passes moves the late count only (BR10): at 10:02 Staf S2 holds 3 late", async () => {
        const result = await readWorkload(jakarta("2027-01-18T10:02"));

        expect(summary(result)[0]).toEqual(["Staf S2", 3, 3, true]);
    });

    test("waiting_requester is open but never late (Staf S1: TKT-103)", async () => {
        const result = await readWorkload(jakarta("2027-02-01T10:00"));

        const s1 = result.items.find((item) => item.person.id === cast.s1.person.id);
        expect(s1).toMatchObject({ open_count: 2, late_count: 1 });
    });

    test("agreement with the S5 staff options: every person of `it_staff=true` is a row with is_it_staff and the same open count", async () => {
        const options = await listPersons({ it_staff: true, take: 100 } as Parameters<typeof listPersons>[0]);
        const result = await readWorkload(NOW);

        expect(options.items.length).toBeGreaterThanOrEqual(3);
        for (const option of options.items) {
            const row = result.items.find((item) => item.person.id === option.id);
            expect(row).toMatchObject({ is_it_staff: true, open_count: option.open_tickets });
        }
    });

    test("AB3: the answer keys equal the keys of the shared schema, and the answer passes that schema", async () => {
        const result = await readWorkload(NOW);

        expect(Object.keys(result).sort()).toEqual(Object.keys(ResponseTicketDashboardWorkloadSchema.shape).sort());
        expect(Object.keys(result.items[0]!).sort()).toEqual(Object.keys(ResponseTicketDashboardWorkloadSchema.shape.items.element.shape).sort());
        expect(Object.keys(result.items[0]!.person).sort()).toEqual(["id", "name"]);
        expect(result.generated_at).toEqual(NOW);
        expect(ResponseTicketDashboardWorkloadSchema.safeParse(result).success).toBe(true);
    });

    test("D09, N5: all rows come from one SQL statement, not one per person", async () => {
        const { result, statements } = await recordStatements(() => readWorkload(NOW));

        expect(result.items).toHaveLength(4);
        expect(statements).toHaveLength(1);
    });
});

describe("readWorkload: order and edge cases (BR6, BR7, A2)", () => {
    test("a tie of the open count and the late count is broken by the name, then by the id (A2)", async () => {
        const ani = await createPerson(PREFIX, "ani", { name: "Ani", keys: { it_staff: true } });
        const twinA = await createPerson(PREFIX, "twin-a", { name: "Zed", keys: { it_staff: true } });
        const twinB = await createPerson(PREFIX, "twin-b", { name: "Zed", keys: { it_staff: true } });

        const result = await readWorkload(NOW);

        const zeds = result.items.filter((item) => item.person.name === "Zed").map((item) => item.person.id);
        expect(zeds).toEqual([twinA.person.id, twinB.person.id].sort());
        const names = result.items.map((item) => item.person.name);
        expect(names.indexOf("Ani")).toBeLessThan(names.indexOf("Staf S1"));
        expect(names.indexOf("Staf S3")).toBeLessThan(names.indexOf("Zed"));
        expect(ani.person.id).toBeDefined();
    });

    test("a more late count ranks above a lower late count at the same open count", async () => {
        await insertAssigned(cast, 501, "in_progress", cast.s1, jakarta("2027-01-17T10:00"));
        await insertAssigned(cast, 502, "in_progress", cast.s1, jakarta("2027-01-19T10:00"));
        await insertAssigned(cast, 503, "in_progress", cast.s2, jakarta("2027-01-19T10:00"));
        await insertAssigned(cast, 504, "in_progress", cast.s2, jakarta("2027-01-20T10:00"));

        const result = await readWorkload(NOW);

        expect(summary(result).slice(0, 2)).toEqual([["Staf S1", 2, 1, true], ["Staf S2", 2, 0, true]]);
    });

    test("an IT Admin who holds the IT Staff key is a row (S1 A1)", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin Ganda", keys: { it_admin: true, it_staff: true } });

        const result = await readWorkload(NOW);

        expect(result.items.find((item) => item.person.id === admin.person.id)).toMatchObject({ is_it_staff: true, open_count: 0, late_count: 0 });
    });

    test("an IT Admin without the IT Staff key and without an open ticket has no row", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin Saja", keys: { it_admin: true } });

        const result = await readWorkload(NOW);

        expect(result.items.map((item) => item.person.id)).not.toContain(admin.person.id);
    });

    test("only the open statuses count: a resolved ticket of a staff member adds nothing", async () => {
        await insertAssigned(cast, 505, "resolved", cast.s3, jakarta("2027-01-10T10:00"), {
            resolved_at: jakarta("2027-01-10T09:00"), close_allowed_at: jakarta("2027-01-17T09:00"),
        });
        await insertAssigned(cast, 506, "rejected", cast.s3, jakarta("2027-01-10T10:00"));
        await insertAssigned(cast, 507, "cancelled", cast.s3, jakarta("2027-01-10T10:00"));

        const result = await readWorkload(NOW);

        expect(result.items.find((item) => item.person.id === cast.s3.person.id)).toMatchObject({ open_count: 0, late_count: 0 });
    });

    test("with no ticket every IT Staff shows with 0 and 0, and the answer still carries generated_at (BR6)", async () => {
        const result = await readWorkload(NOW);

        expect(result.generated_at).toEqual(NOW);
        expect(result.items.map((item) => item.person.id)).not.toContain(cast.citra.person.id);
        expect(result.items.every((item) => item.open_count === 0 && item.late_count === 0)).toBe(true);
    });
});

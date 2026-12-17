import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { getTargetDefaults, saveTargetDefaults } from "../../../modules/application/ticket/target-default/target-default.service.js";
import { ResponseTargetDefaultSchema } from "../../../modules/application/ticket/target-default/target-default.schema.js";
import { suggestTarget } from "../../../modules/application/ticket/ticket.service.js";
import { cleanupTickets, createPerson, insertTicket, seedCategory } from "../ticket.fixture.js";

// This table is shared state with three fixed rows (data.md → Delete strategy). Each test puts 8, 24, and 48 back in `finally`.
const PREFIX = "ttd-";
const DEFAULTS = { high_hours: 8, medium_hours: 24, low_hours: 48 };
const wib = (iso: string): Date => new Date(`${iso}+07:00`);

const restoreDefaults = async () => {
    await prisma.$executeRaw`
        INSERT INTO ticket_target_defaults (priority, resolution_hours, updated_at)
        VALUES ('high'::"TicketPriority", 8, now()), ('medium'::"TicketPriority", 24, now()), ('low'::"TicketPriority", 48, now())
        ON CONFLICT (priority) DO UPDATE SET resolution_hours = EXCLUDED.resolution_hours`;
};
const rows = async () => Object.fromEntries((await prisma.ticketTargetDefault.findMany()).map((row) => [row.priority, row.resolution_hours]));

beforeEach(restoreDefaults);
afterEach(async () => {
    await prisma.$executeRaw`DROP TRIGGER IF EXISTS ttd_fail_update ON ticket_target_defaults`;
    await prisma.$executeRaw`DROP FUNCTION IF EXISTS ttd_fail_update()`;
    await restoreDefaults();
    await cleanupTickets(PREFIX);
});

describe("getTargetDefaults", () => {
    test("AC27: the read gives 8, 24, and 48 after a reset, in the shared answer schema", async () => {
        const result = await getTargetDefaults();

        expect(ResponseTargetDefaultSchema.safeParse(result).success).toBe(true);
        expect(result).toEqual(DEFAULTS);
    });

    test("a missing row gives an unhandled error (a data fault, logged, rendered as a plain 500) and no invented value", async () => {
        await prisma.ticketTargetDefault.delete({ where: { priority: "low" } });

        const error = await getTargetDefaults().then(() => null, (caught: unknown) => caught);

        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toContain("ticket_target_defaults row is missing");
        expect(error).not.toHaveProperty("statusCode");
    });
});

describe("saveTargetDefaults", () => {
    test("AC28: a save of 6 hours for high changes the read, a stored ticket target stays, the next proposal is 16.00 from Monday 10.00", async () => {
        const person = await createPerson(PREFIX, "rina", { name: "Rina" });
        const staff = await createPerson(PREFIX, "staff", { name: "Staff", keys: { it_staff: true } });
        const stored = new Date("2027-01-11T11:00:00.000Z");
        const ticket = await insertTicket(person, await seedCategory(), { assignee_id: staff.person.id, priority: "high", target_at: stored });

        const saved = await saveTargetDefaults({ ...DEFAULTS, high_hours: 6 });

        expect(saved).toEqual({ high_hours: 6, medium_hours: 24, low_hours: 48 });
        expect(await getTargetDefaults()).toEqual(saved);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).target_at).toEqual(stored);
        const admin = await createPerson(PREFIX, "admin", { name: "Admin", keys: { it_admin: true } });
        expect((await suggestTarget(admin.sub, ticket.number, { priority: "high" }, wib("2027-01-11T10:00:00"))).suggested_at).toEqual(wib("2027-01-11T16:00:00"));
    });

    test("AC29 (data side): 1 and 720 are stored", async () => {
        const saved = await saveTargetDefaults({ high_hours: 1, medium_hours: 720, low_hours: 720 });

        expect(saved).toEqual({ high_hours: 1, medium_hours: 720, low_hours: 720 });
        expect(await rows()).toEqual({ high: 1, medium: 720, low: 720 });
    });

    test("the save updates the three rows in one transaction: a forced failure on the second row leaves all three as they were (D03)", async () => {
        await prisma.$executeRaw`
            CREATE OR REPLACE FUNCTION ttd_fail_update() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF NEW.priority = 'medium' THEN RAISE EXCEPTION 'forced target default failure'; END IF;
                RETURN NEW;
            END $$`;
        await prisma.$executeRaw`CREATE TRIGGER ttd_fail_update BEFORE UPDATE ON ticket_target_defaults FOR EACH ROW EXECUTE FUNCTION ttd_fail_update()`;

        const error = await saveTargetDefaults({ high_hours: 1, medium_hours: 2, low_hours: 3 }).then(() => null, (caught: unknown) => caught);

        expect(error).toBeInstanceOf(Error);
        expect(await rows()).toEqual({ high: 8, medium: 24, low: 48 });
    });

    test("D14: two parallel saves leave the values of one request, never a mix", async () => {
        const first = { high_hours: 1, medium_hours: 2, low_hours: 3 };
        const second = { high_hours: 10, medium_hours: 20, low_hours: 30 };

        await Promise.all(Array.from({ length: 5 }, async () => {
            await Promise.all([saveTargetDefaults(first), saveTargetDefaults(second)]);
            const current = await getTargetDefaults();
            expect([first, second]).toContainEqual(current);
        }));
        expect([first, second]).toContainEqual(await getTargetDefaults());
    });

    test("a missing row gives a server error and writes nothing", async () => {
        await prisma.ticketTargetDefault.delete({ where: { priority: "low" } });

        const error = await saveTargetDefaults({ high_hours: 1, medium_hours: 2, low_hours: 3 }).then(() => null, (caught: unknown) => caught);

        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toContain("ticket_target_defaults row is missing");
        expect(error).not.toHaveProperty("statusCode");
        expect(await rows()).toEqual({ high: 8, medium: 24 });
    });
});

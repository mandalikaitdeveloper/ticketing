import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import {
    CATEGORY_SET_LOCK_KEY,
    activateCategory,
    addCategory,
    deactivateCategory,
    listCategories,
    updateCategory,
} from "../../modules/application/category/category.service.js";
import { editTicket, getTicket, listCategories as listFormOptions } from "../../modules/application/ticket/ticket.service.js";
import { resetDatabase } from "../setup.js";
import { cleanupTickets, createPerson, insertTicket, insertChange, REQUESTER_SESSION } from "../ticket/ticket.fixture.js";

// A test adds, renames, and deactivates categories. `resetDatabase()` (N5) puts the five seed rows back before and after each test:
// Akun dan akses 1, Aplikasi 2, Jaringan 3, Perangkat kerja 4, Lainnya 5 (all active).
const PREFIX = "cat-";
const SEED = ["Akun dan akses", "Aplikasi", "Jaringan", "Perangkat kerja", "Lainnya"];

beforeEach(resetDatabase);
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await resetDatabase();
});

/**
 * A deterministic race (S5 lesson): the test holds the set lock, starts the calls, waits until every call waits on the lock,
 * then releases it. Without the lock in the service no call waits, and the helper throws, so the mutation cannot pass (N8).
 */
async function raceOnHeldSetLock(start: () => Promise<unknown>[]): Promise<PromiseSettledResult<unknown>[]> {
    let release!: () => void;
    let held!: () => void;
    const heldSignal = new Promise<void>((resolve) => (held = resolve));
    const releaseSignal = new Promise<void>((resolve) => (release = resolve));
    const holder = prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${CATEGORY_SET_LOCK_KEY}::bigint)::text AS locked`;
        held();
        await releaseSignal;
    }, { timeout: 30_000 });
    await heldSignal;
    const calls = start();
    const settled = Promise.allSettled(calls);
    try {
        for (let attempt = 0; attempt < 100; attempt += 1) {
            const waiting = await prisma.$queryRaw<{ count: number }[]>`
                SELECT COUNT(*)::int AS count FROM pg_locks WHERE locktype = 'advisory' AND NOT granted`;
            if ((waiting[0]?.count ?? 0) >= calls.length) break;
            if (attempt === 99) throw new Error("the calls do not wait on the category set lock");
            await Bun.sleep(50);
        }
    } finally {
        release();
        await holder;
    }
    return settled;
}

const failure = async (run: () => Promise<unknown>): Promise<unknown> => run().then(() => null, (caught: unknown) => caught);
const byName = (name: string) => prisma.category.findFirstOrThrow({ where: { name } });
const names = async () => (await listCategories()).items.map((item) => item.name);

describe("listCategories", () => {
    test("AC18: gives every category in the order sort_order, then name, with the limit 100", async () => {
        const result = await listCategories();

        expect(result.limit).toBe(100);
        expect(result.items.map((item) => [item.name, item.sort_order, item.is_active])).toEqual([
            ["Akun dan akses", 1, true], ["Aplikasi", 2, true], ["Jaringan", 3, true], ["Perangkat kerja", 4, true], ["Lainnya", 5, true],
        ]);
    });

    test("AC18: an inactive category stays in the list, in its place", async () => {
        await deactivateCategory((await byName("Jaringan")).id);

        expect(await names()).toEqual(SEED);
        expect((await listCategories()).items.find((item) => item.name === "Jaringan")?.is_active).toBe(false);
    });

    test("equal numbers are ordered by name", async () => {
        await addCategory({ name: "Email", sort_order: 5 });

        expect(await names()).toEqual(["Akun dan akses", "Aplikasi", "Jaringan", "Perangkat kerja", "Email", "Lainnya"]);
    });
});

describe("addCategory", () => {
    test("AC3: without a number the new category gets the highest number plus 1, after Lainnya in the S2 options read", async () => {
        const created = await addCategory({ name: "Printer" });

        expect(created).toMatchObject({ name: "Printer", sort_order: 6, is_active: true });
        const options = await listFormOptions(await sub());
        expect(options.items.map((item) => item.name)).toEqual([...SEED, "Printer"]);
    });

    test("AC4: with the number 5 the new category sits before Lainnya (equal numbers, name order)", async () => {
        const created = await addCategory({ name: "Email", sort_order: 5 });

        expect(created.sort_order).toBe(5);
        const options = await listFormOptions(await sub());
        expect(options.items.map((item) => item.name)).toEqual(["Akun dan akses", "Aplikasi", "Jaringan", "Perangkat kerja", "Email", "Lainnya"]);
    });

    test("BR4: when the highest number is 999 the new category gets 999 too", async () => {
        await prisma.category.update({ where: { id: (await byName("Lainnya")).id }, data: { sort_order: 999 } });

        const created = await addCategory({ name: "Printer" });

        expect(created.sort_order).toBe(999);
    });

    test("AC9 of the name: the name is trimmed", async () => {
        expect((await addCategory({ name: "  Printer  " })).name).toBe("Printer");
    });

    test("AC6: a name equal to another without regard to case gives 409 CATEGORY_NAME_TAKEN with the field", async () => {
        const error = await failure(() => addCategory({ name: "jaringan" }));

        expect(error).toBeInstanceOf(ConflictError);
        expect((error as ConflictError).code).toBe("CATEGORY_NAME_TAKEN");
        expect((error as ConflictError).details).toEqual({ field: "name" });
    });

    test("AC6: an inactive category keeps its name taken", async () => {
        await deactivateCategory((await byName("Jaringan")).id);

        const error = await failure(() => addCategory({ name: "Jaringan" }));

        expect((error as ConflictError).code).toBe("CATEGORY_NAME_TAKEN");
        expect(await prisma.category.count()).toBe(5);
    });

    test("AC17: with 100 rows the add gives 409 CATEGORY_LIMIT_REACHED; with 99 rows it succeeds", async () => {
        await prisma.category.createMany({ data: Array.from({ length: 94 }, (_, index) => ({ name: `Fill ${index}`, sort_order: 10 })) });
        expect(await prisma.category.count()).toBe(99);

        const ok = await addCategory({ name: "Nomor 100" });
        const error = await failure(() => addCategory({ name: "Nomor 101" }));

        expect(ok.name).toBe("Nomor 100");
        expect(error).toBeInstanceOf(ConflictError);
        expect((error as ConflictError).code).toBe("CATEGORY_LIMIT_REACHED");
        expect(await prisma.category.count()).toBe(100);
    });

    test("AC17: two parallel adds at 99 rows give one success, one 409 CATEGORY_LIMIT_REACHED, and 100 rows (N8)", async () => {
        await prisma.category.createMany({ data: Array.from({ length: 94 }, (_, index) => ({ name: `Fill ${index}`, sort_order: 10 })) });

        const results = await raceOnHeldSetLock(() => [addCategory({ name: "Paralel A" }), addCategory({ name: "Paralel B" })]);

        const rejected = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        expect((rejected[0]!.reason as ConflictError).code).toBe("CATEGORY_LIMIT_REACHED");
        expect(await prisma.category.count()).toBe(100);
    });

    test("two parallel adds of the same name give one success and one 409 CATEGORY_NAME_TAKEN", async () => {
        const results = await Promise.allSettled([addCategory({ name: "Sama" }), addCategory({ name: "SAMA" })]);

        const rejected = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
        expect(rejected).toHaveLength(1);
        expect((rejected[0]!.reason as ConflictError).code).toBe("CATEGORY_NAME_TAKEN");
    });
});

describe("updateCategory", () => {
    test("AC9: a rename to the same name in other case passes and keeps the id", async () => {
        const before = await byName("Aplikasi");

        const result = await updateCategory(before.id, { name: "aplikasi" });

        expect(result.changed).toBe(true);
        expect(result.category).toEqual({ id: before.id, name: "aplikasi", sort_order: 2, is_active: true });
    });

    test("AC6: a rename to the name of another category gives 409 CATEGORY_NAME_TAKEN with the field", async () => {
        const error = await failure(async () => updateCategory((await byName("Aplikasi")).id, { name: "JARINGAN" }));

        expect(error).toBeInstanceOf(ConflictError);
        expect((error as ConflictError).code).toBe("CATEGORY_NAME_TAKEN");
        expect((error as ConflictError).details).toEqual({ field: "name" });
    });

    test("AC10: Lainnya at 99 is last, and an add without a number goes to 100", async () => {
        const lainnya = await byName("Lainnya");

        await updateCategory(lainnya.id, { sort_order: 99 });
        const created = await addCategory({ name: "Printer" });

        expect(created.sort_order).toBe(100);
        expect(await names()).toEqual(["Akun dan akses", "Aplikasi", "Jaringan", "Perangkat kerja", "Lainnya", "Printer"]);
    });

    test("a no-op (the same values after trim) writes nothing and reports changed false with the stored values", async () => {
        const before = await byName("Jaringan");

        const result = await updateCategory(before.id, { name: " Jaringan ", sort_order: 3 });

        expect(result.changed).toBe(false);
        expect(result.category).toEqual({ id: before.id, name: "Jaringan", sort_order: 3, is_active: true });
        const after = await byName("Jaringan");
        expect(after.updated_at.getTime()).toBe(before.updated_at.getTime());
    });

    test("only the sent field changes: an order number alone keeps the name", async () => {
        const before = await byName("Jaringan");

        const result = await updateCategory(before.id, { sort_order: 9 });

        expect(result.category).toEqual({ id: before.id, name: "Jaringan", sort_order: 9, is_active: true });
        expect(result.before).toEqual({ name: "Jaringan", sort_order: 3 });
    });

    test("AB6: an unknown id gives 404 CATEGORY_NOT_FOUND", async () => {
        const error = await failure(() => updateCategory(crypto.randomUUID(), { name: "X" }));

        expect(error).toBeInstanceOf(NotFoundError);
        expect((error as NotFoundError).code).toBe("CATEGORY_NOT_FOUND");
    });

    test("a rename of an inactive category passes (BR5)", async () => {
        const jaringan = await byName("Jaringan");
        await deactivateCategory(jaringan.id);

        const result = await updateCategory(jaringan.id, { name: "Jaringan dan koneksi" });

        expect(result.category).toMatchObject({ name: "Jaringan dan koneksi", is_active: false });
    });
});

describe("deactivateCategory and activateCategory", () => {
    test("AC11: deactivate drops the category from the S2 options read; a ticket keeps its category", async () => {
        const requester = await createPerson(PREFIX, "rina", { name: "Rina" });
        const jaringan = await byName("Jaringan");
        const ticket = await insertTicket(requester, jaringan);

        const result = await deactivateCategory(jaringan.id);

        expect(result.changed).toBe(true);
        expect(result.category.is_active).toBe(false);
        const options = await listFormOptions(requester.sub);
        expect(options.items.map((item) => item.name)).not.toContain("Jaringan");
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).category_id).toBe(jaringan.id);
        // The ticket still shows the inactive category, and the edit of the Requester keeps it as the current category (S2 A7).
        expect((await getTicket(requester.sub, ticket.number, REQUESTER_SESSION)).category).toEqual({ id: jaringan.id, name: "Jaringan", is_active: false });
        const edited = await editTicket(requester.sub, ticket.number, {
            title: "Printer lantai 3 mati", type: "incident", category_id: jaringan.id, description: "Fixture description", version: 1,
        }, REQUESTER_SESSION);
        expect(edited.changed).toBe(true);
        expect(edited.ticket.category.id).toBe(jaringan.id);
        // Another inactive category is not an option for the edit.
        const other = await byName("Aplikasi");
        await deactivateCategory(other.id);
        const refused = await failure(() => editTicket(requester.sub, ticket.number, {
            title: "Printer lantai 3 mati", type: "incident", category_id: other.id, description: "Fixture description", version: 2,
        }, REQUESTER_SESSION));
        expect(refused).toMatchObject({ statusCode: 422 });
    });

    test("AC13: the last active category gives 409 CATEGORY_LAST_ACTIVE", async () => {
        await prisma.category.updateMany({ where: { name: { not: "Lainnya" } }, data: { is_active: false } });

        const error = await failure(async () => deactivateCategory((await byName("Lainnya")).id));

        expect(error).toBeInstanceOf(ConflictError);
        expect((error as ConflictError).code).toBe("CATEGORY_LAST_ACTIVE");
        expect((await byName("Lainnya")).is_active).toBe(true);
    });

    test("AC14: two parallel deactivations of the last two active give one success, one 409, and one active row (N8)", async () => {
        await prisma.category.updateMany({ where: { name: { notIn: ["Aplikasi", "Lainnya"] } }, data: { is_active: false } });
        const [aplikasi, lainnya] = [await byName("Aplikasi"), await byName("Lainnya")];

        const results = await raceOnHeldSetLock(() => [deactivateCategory(aplikasi.id), deactivateCategory(lainnya.id)]);

        const rejected = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        expect((rejected[0]!.reason as ConflictError).code).toBe("CATEGORY_LAST_ACTIVE");
        expect(await prisma.category.count({ where: { is_active: true } })).toBe(1);
    });

    test("AC15: activate brings the category back between Aplikasi and Perangkat kerja in the S2 options read", async () => {
        const jaringan = await byName("Jaringan");
        await deactivateCategory(jaringan.id);

        const result = await activateCategory(jaringan.id);

        expect(result.changed).toBe(true);
        const options = await listFormOptions(await sub());
        expect(options.items.map((item) => item.name)).toEqual(SEED);
    });

    test("AC16: a repeat deactivate and a repeat activate write nothing and answer the item", async () => {
        const jaringan = await byName("Jaringan");

        const activeAgain = await activateCategory(jaringan.id);
        await deactivateCategory(jaringan.id);
        const stamp = (await byName("Jaringan")).updated_at.getTime();
        const inactiveAgain = await deactivateCategory(jaringan.id);

        expect(activeAgain.changed).toBe(false);
        expect(inactiveAgain.changed).toBe(false);
        expect(inactiveAgain.category.is_active).toBe(false);
        expect((await byName("Jaringan")).updated_at.getTime()).toBe(stamp);
    });

    test("AB6: an unknown id gives 404 CATEGORY_NOT_FOUND on both actions", async () => {
        const id = crypto.randomUUID();

        expect(((await failure(() => deactivateCategory(id))) as NotFoundError).code).toBe("CATEGORY_NOT_FOUND");
        expect(((await failure(() => activateCategory(id))) as NotFoundError).code).toBe("CATEGORY_NOT_FOUND");
    });
});

describe("a category rename and the S5 history (AC8)", () => {
    test("the ticket detail shows the new name; a reclassified history row keeps the old name", async () => {
        const requester = await createPerson(PREFIX, "rina", { name: "Rina" });
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const jaringan = await byName("Jaringan");
        const ticket = await insertTicket(requester, jaringan);
        await insertChange(ticket.number, admin, "reclassified", 2, { category: { id: jaringan.id, name: "Jaringan" } }, {
            category: { id: jaringan.id, name: "Jaringan" },
        });

        await updateCategory(jaringan.id, { name: "Jaringan dan koneksi" });

        const detail = await getTicket(requester.sub, ticket.number, REQUESTER_SESSION);
        expect(detail.category.name).toBe("Jaringan dan koneksi");
        const history = await prisma.ticketChange.findFirstOrThrow({ where: { ticket_number: ticket.number, type: "reclassified" } });
        expect(JSON.stringify(history.before)).toContain("Jaringan");
        expect(JSON.stringify(history.before)).not.toContain("Jaringan dan koneksi");
    });
});

/** The sub of a person that the S2 options read accepts. */
async function sub(): Promise<string> {
    return (await createPerson(PREFIX, `reader-${crypto.randomUUID().slice(0, 8)}`, { name: "Reader" })).sub;
}

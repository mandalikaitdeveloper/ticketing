import type { Category, Person, Prisma, Ticket, TicketChangeType } from "@prisma/client";
import prisma from "../../config/prisma.js";
import { createRequestHash } from "../../modules/application/ticket/ticket.utils.js";
import type { RequestTicketCreateDTO } from "../../modules/application/ticket/ticket.schema.js";

/** Fixtures of the ticket tests. Every row of one test file carries its prefix, so `cleanupTickets(prefix)` deletes only those rows. */

export type TestPerson = { person: Person; sub: string };

type RoleKeys = { requester?: boolean; it_staff?: boolean; it_admin?: boolean };
type PersonOptions = { name?: string; departmentSlug?: string | null; keys?: RoleKeys; isSystem?: boolean };

/** The IT Staff, as the picker of S1 lists them: the key held at the last login (S1 BR7). */
export const staffKeys: RoleKeys = { it_staff: true };

/**
 * A person row as the login would write it. `departmentSlug` makes (or reuses) a department with that slug.
 * `keys` sets the role-key flags (default: the Requester key only). `isSystem` marks an `is_system` account.
 */
export async function createPerson(prefix: string, label: string, options: PersonOptions = {}): Promise<TestPerson> {
    const sub = `${prefix}${label}-${crypto.randomUUID()}`;
    const department = options.departmentSlug
        ? await prisma.department.upsert({ where: { slug: options.departmentSlug }, update: {}, create: { slug: options.departmentSlug, display_name: "Gudang" } })
        : null;
    const person = await prisma.person.create({
        data: {
            sub, email: `${sub}@test.local`, name: options.name ?? label, is_system: options.isSystem ?? false, department_id: department?.id ?? null,
            holds_requester_key: options.keys?.requester ?? (options.keys === undefined),
            holds_it_staff_key: options.keys?.it_staff ?? false,
            holds_it_admin_key: options.keys?.it_admin ?? false,
            last_login_at: new Date(),
        },
    });
    return { person, sub };
}

export const seedCategory = (): Promise<Category> => prisma.category.findFirstOrThrow({ where: { is_active: true }, orderBy: { sort_order: "asc" } });

export const createCategory = (name: string, is_active = true): Promise<Category> =>
    prisma.category.create({ data: { name, is_active, sort_order: 900 } });

export const createBody = (categoryId: string, overrides: Partial<RequestTicketCreateDTO> = {}): RequestTicketCreateDTO => ({
    title: "Printer lantai 2 mati",
    type: "incident",
    category_id: categoryId,
    description: "Printer tidak mencetak sejak pagi",
    idempotency_key: crypto.randomUUID(),
    ...overrides,
});

type TicketOverrides = Partial<Pick<Ticket, "number" | "title" | "description" | "type" | "status" | "version" | "updated_at" | "assignee_id" | "priority" | "target_at">>;

/**
 * The assignee, the priority, and the target go together or not at all: the CHECK `tickets_assignment_complete` (BR4, BR19).
 * A fixture that sets `assignee_id` gets a priority and a target by default. One or two values without an assignee throw here,
 * so a wrong fixture fails with a clear message and not with a constraint error.
 */
function assignmentValues(overrides: TicketOverrides): Pick<TicketOverrides, "assignee_id" | "priority" | "target_at"> {
    const { assignee_id, priority, target_at } = overrides;
    if (assignee_id === undefined || assignee_id === null) {
        if (priority != null || target_at != null) throw new Error("fixture: a priority or a target needs an assignee_id (tickets_assignment_complete)");
        return {};
    }
    return { assignee_id, priority: priority ?? "high", target_at: target_at ?? new Date(Date.now() + 86_400_000) };
}

/** A ticket row with its `created` history row, written straight through Prisma. Used to start a test from any status. */
export async function insertTicket(owner: TestPerson, category: Category, overrides: TicketOverrides = {}): Promise<Ticket> {
    const title = overrides.title ?? "Fixture ticket";
    const description = overrides.description ?? "Fixture description";
    const type = overrides.type ?? "incident";
    const ticket = await prisma.ticket.create({
        data: {
            ...(overrides.number !== undefined ? { number: overrides.number } : {}),
            requester_id: owner.person.id, department_id: owner.person.department_id, category_id: category.id,
            type, title, description, status: overrides.status ?? "new", version: overrides.version ?? 1,
            idempotency_key: crypto.randomUUID(),
            request_hash: createRequestHash({ title, type, category_id: category.id, description }),
            // CHECK constraints of later slices: a waiting ticket has a wait time, a resolved ticket a resolve time and a close time.
            ...(overrides.status === "waiting_requester" ? { waiting_since: new Date() } : {}),
            ...(overrides.status === "resolved" ? { resolved_at: new Date(), close_allowed_at: new Date(Date.now() + 5 * 86_400_000) } : {}),
            ...assignmentValues(overrides),
            ...(overrides.updated_at ? { updated_at: overrides.updated_at } : {}),
        },
    });
    await prisma.ticketChange.create({
        data: { ticket_number: ticket.number, type: "created", version: 1, actor_id: owner.person.id, after: { status: "new" } },
    });
    return ticket;
}

/** One history row written straight through Prisma, for a test that starts from a status the S5 actions cannot reach. */
export const insertChange = (
    ticketNumber: number, actor: TestPerson, type: TicketChangeType, version: number,
    before: Prisma.InputJsonValue | null, after: Prisma.InputJsonValue,
) =>
    prisma.ticketChange.create({
        data: { ticket_number: ticketNumber, type, version, actor_id: actor.person.id, ...(before === null ? {} : { before }), after },
    });

/**
 * Force a failure of every `ticket_changes` insert while `run` works (N10, T04: no Prisma mock).
 * A temporary BEFORE INSERT trigger raises an exception. The tests run serial and the `_test` database only,
 * so no other test sees it. The `finally` drops it.
 */
export async function withFailingChangeInsert<T>(run: () => Promise<T>): Promise<T> {
    await prisma.$executeRaw`
        CREATE OR REPLACE FUNCTION ticket_test_fail_change() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'forced ticket_changes failure'; END $$`;
    await prisma.$executeRaw`
        CREATE TRIGGER ticket_test_fail_change BEFORE INSERT ON ticket_changes
        FOR EACH ROW EXECUTE FUNCTION ticket_test_fail_change()`;
    try {
        return await run();
    } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS ticket_test_fail_change ON ticket_changes`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS ticket_test_fail_change()`;
    }
}

/** Number of sessions of this database that wait for a lock. Used to hold a race until every caller waits (L036, L153). */
export async function lockWaiters(): Promise<number> {
    const [row] = await prisma.$queryRaw<Array<{ waiting: number }>>`
        SELECT COUNT(*)::int AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    return row?.waiting ?? 0;
}

/**
 * A deterministic race (L036): hold the row lock of one ticket, start the callers, wait until `waiters` sessions wait for
 * the lock, then release. Every caller reaches the lock before any of them can commit, so a missing lock or version check fails the test.
 */
export async function raceOnHeldLock(number: number, waiters: number, start: () => Promise<unknown>[]): Promise<PromiseSettledResult<unknown>[]> {
    let release!: () => void;
    const released = new Promise<void>((resolve) => { release = resolve; });
    let taken!: () => void;
    const lockTaken = new Promise<void>((resolve) => { taken = resolve; });
    const holder = prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT number FROM tickets WHERE number = ${number} FOR UPDATE`;
        taken();
        await released;
    }, { timeout: 20_000 });
    await lockTaken;
    const calls = start().map((call): Promise<PromiseSettledResult<unknown>> =>
        call.then((value) => ({ status: "fulfilled", value }), (reason: unknown) => ({ status: "rejected", reason })));
    await waitUntil(async () => (await lockWaiters()) >= waiters);
    release();
    await holder;
    return Promise.all(calls);
}

export async function waitUntil(done: () => Promise<boolean>): Promise<void> {
    for (let attempt = 0; attempt < 250; attempt += 1) {
        if (await done()) return;
        await Bun.sleep(20);
    }
    throw new Error("race setup timed out");
}

/** Delete the rows of one test file: history, tickets, persons, then the departments and categories that carry the prefix. */
export async function cleanupTickets(prefix: string): Promise<void> {
    const persons = await prisma.person.findMany({ where: { sub: { startsWith: prefix } }, select: { id: true } });
    const ids = persons.map((person) => person.id);
    await prisma.ticketChange.deleteMany({ where: { OR: [{ actor_id: { in: ids } }, { ticket: { requester_id: { in: ids } } }] } });
    await prisma.ticket.deleteMany({ where: { requester_id: { in: ids } } });
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: prefix } } });
    await prisma.person.deleteMany({ where: { id: { in: ids } } });
    await prisma.department.deleteMany({ where: { slug: { startsWith: prefix } } });
    await prisma.category.deleteMany({ where: { name: { startsWith: prefix } } });
}

import type { Category, Person, Prisma, Ticket, TicketAttachment, TicketAttachmentKind, TicketChangeType, TicketReply } from "@prisma/client";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { effectiveKeys } from "@ticketing/shared/rbac/scope";
import prisma from "../../config/prisma.js";
import { createRequestHash, type SessionActor } from "../../modules/application/ticket/ticket.utils.js";
import type { RequestTicketCreateDTO } from "../../modules/application/ticket/ticket.schema.js";

/** Fixtures of the ticket tests. Every row of one test file carries its prefix, so `cleanupTickets(prefix)` deletes only those rows. */

export type TestPerson = { person: Person; sub: string };

/** A preset of FRM-IT-03 §IV (README BR6). A fixture person holds the union of the presets that it names. */
type RoleKeys = { requester?: boolean; it_staff?: boolean; it_admin?: boolean };
type PersonOptions = {
    name?: string;
    departmentSlug?: string | null;
    /** Presets to hold (default: the Requester preset). */
    keys?: RoleKeys;
    /** Extra keys on top of `keys`, for example `ticketing:ticket:work` for Eka. */
    extraKeys?: readonly string[];
    isSystem?: boolean;
};

/** The IT Staff, as the picker of S1 lists them: the keys held at the last login (S1 BR7). */
export const staffKeys: RoleKeys = { it_staff: true };

/** Keys of the presets named by `keys`, plus `extraKeys`, without duplicates. */
export function presetKeys(keys: RoleKeys | undefined, extraKeys: readonly string[] = []): string[] {
    const held = keys === undefined ? { requester: true } : keys;
    return [...new Set([
        ...(held.requester ? PRESET_REQUESTER : []),
        ...(held.it_staff ? PRESET_IT_STAFF : []),
        ...(held.it_admin ? PRESET_IT_ADMIN : []),
        ...extraKeys,
    ])];
}

/** A service session of the effective keys of `keys` (README BR8). `isSystem` adds the non-actor keys only. */
export const sessionOf = (keys: readonly string[], isSystem = false): SessionActor => ({ keys: effectiveKeys({ is_system: isSystem, keys }) });

/** The preset sessions of the old roles: Requester, IT Staff, and IT Admin. Each holds only the keys of its own preset. */
export const REQUESTER_SESSION: SessionActor = sessionOf(PRESET_REQUESTER);
export const STAFF_SESSION: SessionActor = sessionOf(presetKeys({ it_staff: true }));
export const ADMIN_SESSION: SessionActor = sessionOf(presetKeys({ it_admin: true }));

/**
 * A person row as the login would write it. `departmentSlug` makes (or reuses) a department with that slug.
 * `keys` names the presets whose key rows the person holds (default: the Requester preset). `isSystem` marks an `is_system` account.
 */
export async function createPerson(prefix: string, label: string, options: PersonOptions = {}): Promise<TestPerson> {
    const sub = `${prefix}${label}-${crypto.randomUUID()}`;
    const department = options.departmentSlug
        ? await prisma.department.upsert({ where: { slug: options.departmentSlug }, update: {}, create: { slug: options.departmentSlug, display_name: "Gudang" } })
        : null;
    const person = await prisma.person.create({
        data: {
            sub, email: `${sub}@test.local`, name: options.name ?? label, is_system: options.isSystem ?? false, department_id: department?.id ?? null,
            last_login_at: new Date(),
            permissions: { create: presetKeys(options.keys, options.extraKeys).map((permission_key) => ({ permission_key })) },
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

type TicketOverrides = Partial<Pick<
    Ticket,
    "number" | "title" | "description" | "type" | "status" | "version" | "updated_at" | "assignee_id" | "priority" | "target_at" | "planned_start_at"
    | "waiting_since" | "first_responded_at" | "resolved_at" | "close_allowed_at"
>>;

/**
 * The S6 columns that the CHECKs tie to the status (data.md → Models): a `waiting_requester` row holds `waiting_since`;
 * a `resolved` row holds `resolved_at` and `close_allowed_at`. An explicit override wins; a `closed` row may carry the pair.
 */
function workValues(overrides: TicketOverrides): Pick<Ticket, "waiting_since" | "first_responded_at" | "resolved_at" | "close_allowed_at"> {
    const waiting = overrides.status === "waiting_requester";
    const resolved = overrides.status === "resolved";
    return {
        waiting_since: overrides.waiting_since ?? (waiting ? new Date() : null),
        first_responded_at: overrides.first_responded_at ?? null,
        resolved_at: overrides.resolved_at ?? (resolved ? new Date() : null),
        close_allowed_at: overrides.close_allowed_at ?? (resolved ? new Date(Date.now() + 5 * 86_400_000) : null),
    };
}

/**
 * The assignee, the priority, and the target go together or not at all: the CHECK `tickets_assignment_complete` (BR4, BR19).
 * A fixture that sets `assignee_id` gets a priority and a target by default. One or two values without an assignee throw here,
 * so a wrong fixture fails with a clear message and not with a constraint error.
 */
function assignmentValues(overrides: TicketOverrides): Pick<TicketOverrides, "assignee_id" | "priority" | "target_at" | "planned_start_at"> {
    const { assignee_id, priority, target_at, planned_start_at } = overrides;
    if (assignee_id === undefined || assignee_id === null) {
        if (priority != null || target_at != null || planned_start_at != null) {
            throw new Error("fixture: a priority, a target, or a planned start needs an assignee_id (tickets_assignment_complete, tickets_planned_start_assigned)");
        }
        return {};
    }
    return {
        assignee_id, priority: priority ?? "high", target_at: target_at ?? new Date(Date.now() + 86_400_000),
        // A planned start is null unless a test sets it: an older assignment has none (BR34).
        ...(planned_start_at != null ? { planned_start_at } : {}),
    };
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
            // CHECK constraints of S6: a waiting ticket has a wait time, a resolved ticket a resolve time and a close time.
            ...workValues(overrides),
            ...assignmentValues(overrides),
            ...(overrides.updated_at ? { updated_at: overrides.updated_at } : {}),
        },
    });
    await prisma.ticketChange.create({
        data: { ticket_number: ticket.number, type: "created", version: 1, actor_id: owner.person.id, after: { status: "new" } },
    });
    return ticket;
}

/** Helper rows (ADR 0025) written straight through Prisma. The ticket needs a PIC first (the deferred trigger `ticket_helpers_need_pic`). */
export const addHelpers = (ticket: Pick<Ticket, "number">, ...helpers: TestPerson[]) =>
    prisma.ticketHelper.createMany({ data: helpers.map((helper) => ({ ticket_number: ticket.number, person_id: helper.person.id })) });

/** The helper ids of a ticket as stored, sorted, for an assertion. */
export const helperIdsOf = async (number: number): Promise<string[]> =>
    (await prisma.ticketHelper.findMany({ where: { ticket_number: number }, select: { person_id: true } })).map((row) => row.person_id).sort();

/** One history row written straight through Prisma, for a test that starts from a status the S5 actions cannot reach. */
export const insertChange = (
    ticketNumber: number, actor: TestPerson, type: TicketChangeType, version: number,
    before: Prisma.InputJsonValue | null, after: Prisma.InputJsonValue,
) =>
    prisma.ticketChange.create({
        data: { ticket_number: ticketNumber, type, version, actor_id: actor.person.id, ...(before === null ? {} : { before }), after },
    });

/** Bytes that carry the signature of a kind, padded to `size` bytes. The name of the file never decides the kind (BR13). */
function withHead(head: number[], size: number, fill = 0x20): Uint8Array {
    const bytes = new Uint8Array(Math.max(size, head.length)).fill(fill);
    bytes.set(head);
    return bytes;
}
export const pngBytes = (size = 64): Uint8Array => withHead([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], size, 0x01);
export const jpgBytes = (size = 64): Uint8Array => withHead([0xff, 0xd8, 0xff, 0xe0], size, 0x01);
export const pdfBytes = (size = 64): Uint8Array => withHead([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37], size, 0x20);
export const txtBytes = (text = "catatan log"): Uint8Array => new TextEncoder().encode(text);
/** The bytes of an .exe (MZ header with NUL bytes): no allowed kind, whatever name the test gives them. */
export const exeBytes = (size = 64): Uint8Array => withHead([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00], size, 0x00);
export const gifBytes = (): Uint8Array => new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00]);
export const docxBytes = (): Uint8Array => withHead([0x50, 0x4b, 0x03, 0x04], 64, 0x00);

export const upload = (name: string, bytes: Uint8Array): { name: string; bytes: Uint8Array } => ({ name, bytes });

/**
 * The `multipart/form-data` body of a create or a reply (S3 N2). Text parts are `fields` (an array repeats the part),
 * files go under the part `files`. The caller sends it without a Content-Type header, so the boundary is set from the body.
 */
export function multipartBody(
    fields: Record<string, string | number | readonly (string | number)[]>,
    files: readonly { name: string; bytes: Uint8Array }[] = [],
): FormData {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) {
        for (const item of Array.isArray(value) ? value : [value]) form.append(name, String(item));
    }
    for (const file of files) form.append("files", new File([file.bytes as BlobPart], file.name, { type: "application/octet-stream" }));
    return form;
}

type AttachmentOverrides = {
    replyId?: string | null;
    position?: number;
    kind?: TicketAttachmentKind;
    name?: string;
    size?: number;
    deleted?: boolean;
    objectKey?: string;
    /** The uploader (BR31). Default: the sender of the reply, or the requester of the ticket for a create file. */
    uploaderId?: string;
};

/** A file row written straight through Prisma. `replyId` null (the default) is a file of the create request (S3 data.md). */
export async function insertAttachment(ticket: Ticket, overrides: AttachmentOverrides = {}): Promise<TicketAttachment> {
    const kind = overrides.kind ?? "png";
    const deleted = overrides.deleted ?? false;
    const reply = overrides.replyId ? await prisma.ticketReply.findUniqueOrThrow({ where: { id: overrides.replyId }, select: { sender_id: true } }) : null;
    return prisma.ticketAttachment.create({
        data: {
            uploader_id: overrides.uploaderId ?? reply?.sender_id ?? ticket.requester_id,
            ticket_number: ticket.number,
            reply_id: overrides.replyId ?? null,
            position: overrides.position ?? 1,
            object_key: overrides.objectKey ?? `ticket-attachments/${crypto.randomUUID()}.${kind}`,
            kind,
            // CHECK: the name and `deleted_at` are a pair (data.md).
            original_name: deleted ? null : (overrides.name ?? `file.${kind}`),
            size_bytes: overrides.size ?? 1024,
            deleted_at: deleted ? new Date() : null,
        },
    });
}

type ReplyOverrides = {
    body?: string; version?: number; deleted?: boolean; createdAt?: Date; idempotencyKey?: string;
    /** The role of the sender at the post time. Default `requester`. */
    senderRole?: TicketReply["sender_role"];
    /** The thread kind. Default `reply`. The CHECK `ticket_replies_kind_sender` ties it to the role (data.md). */
    kind?: TicketReply["kind"];
};

/** A reply row written straight through Prisma. It sets the version of the reply only: the caller raises the ticket version when a test needs it. */
export function insertReply(ticket: Ticket, sender: TestPerson, overrides: ReplyOverrides = {}): Promise<TicketReply> {
    const deleted = overrides.deleted ?? false;
    return prisma.ticketReply.create({
        data: {
            ticket_number: ticket.number,
            sender_id: sender.person.id,
            sender_role: overrides.senderRole ?? "requester",
            kind: overrides.kind ?? "reply",
            // CHECK: the body and `deleted_at` are a pair (data.md).
            body: deleted ? null : (overrides.body ?? "Fixture reply"),
            version: overrides.version ?? ticket.version + 1,
            idempotency_key: overrides.idempotencyKey ?? crypto.randomUUID(),
            request_hash: "a".repeat(64),
            ...(overrides.createdAt ? { created_at: overrides.createdAt } : {}),
            deleted_at: deleted ? new Date() : null,
        },
    });
}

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

/**
 * Number of sessions of this database that sit inside a transaction and wait for the next statement.
 * A service that calls the storage inside `$transaction` shows 1 or more at that moment (D03, N9). The caller's own
 * connection is another one, so the count does not include the query itself.
 */
export async function idleTransactions(): Promise<number> {
    const [row] = await prisma.$queryRaw<Array<{ open: number }>>`
        SELECT COUNT(*)::int AS open FROM pg_stat_activity
        WHERE datname = current_database() AND state = 'idle in transaction'`;
    return row?.open ?? 0;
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
    // S3 rows restrict the ticket and the person: links, files, then replies go first (data.md).
    const tickets = { requester_id: { in: ids } };
    await prisma.ticketAttachmentLink.deleteMany({ where: { OR: [{ person_id: { in: ids } }, { attachment: { ticket: tickets } }] } });
    await prisma.ticketAttachment.deleteMany({ where: { ticket: tickets } });
    await prisma.ticketReply.deleteMany({ where: { OR: [{ sender_id: { in: ids } }, { ticket: tickets }] } });
    await prisma.ticketChange.deleteMany({ where: { OR: [{ actor_id: { in: ids } }, { ticket: { requester_id: { in: ids } } }] } });
    // S9: notifications restrict the ticket and the person (L144).
    await prisma.notification.deleteMany({ where: { OR: [{ recipient_id: { in: ids } }, { staff_id: { in: ids } }, { ticket: tickets }] } });
    // ADR 0025: helper rows restrict the ticket and the person, so they go before both.
    await prisma.ticketHelper.deleteMany({ where: { OR: [{ person_id: { in: ids } }, { ticket: tickets }] } });
    await prisma.ticket.deleteMany({ where: { requester_id: { in: ids } } });
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: prefix } } });
    await prisma.person.deleteMany({ where: { id: { in: ids } } });
    await prisma.department.deleteMany({ where: { slug: { startsWith: prefix } } });
    await prisma.category.deleteMany({ where: { name: { startsWith: prefix } } });
}

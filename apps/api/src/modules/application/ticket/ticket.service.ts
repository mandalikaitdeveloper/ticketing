import type { Prisma } from "@prisma/client";
import prisma from "../../../config/prisma.js";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../../lib/errors.js";
import { decideReplay } from "../../../lib/idempotency.js";
import { isPrismaUniqueErrorOn } from "../../../lib/prisma-errors.js";
import { GetPagination } from "../../../lib/utils/pagination.js";
import type {
    QueryTicketChangeDTO, QueryTicketDTO, RequestTicketCancelDTO, RequestTicketCreateDTO, RequestTicketEditDTO,
    ResponseTicketCategoryListDTO, ResponseTicketChangeListDTO,
    ResponseTicketCreateDTO, ResponseTicketDTO, ResponseTicketListDTO,
} from "./ticket.schema.js";
import {
    ATTACHMENT_SELECT, assertFileCount, attachmentRows, checkFiles, discardObjects, fileHashParts, storeFiles, toAttachmentItem, type UploadedFile,
} from "./internal/attachment.shared.js";
import { allowedActions, createRequestHash, transition } from "./ticket.utils.js";

export const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

/**
 * One select for the detail answer: every field is a plain read of a column or a relation, in one query (D09).
 * Nothing of `idempotency_key`, `request_hash`, or `requester_id` is selected here (H04).
 */
const DETAIL_SELECT = {
    number: true,
    title: true,
    description: true,
    status: true,
    type: true,
    category: { select: { id: true, name: true, is_active: true } },
    department: { select: { slug: true, display_name: true } },
    requester: { select: { id: true, name: true } },
    assignee: { select: { id: true, name: true } },
    priority: true,
    target_at: true,
    first_responded_at: true,
    resolved_at: true,
    close_allowed_at: true,
    next_priority_drop_at: true,
    no_response_close_at: true,
    version: true,
    // The files of the create request: no reply, at most 3 rows, in the order of the post (D09, D10). Never `object_key` (H04).
    attachments: {
        where: { reply_id: null },
        select: ATTACHMENT_SELECT,
        orderBy: { position: "asc" },
    },
    created_at: true,
    updated_at: true,
} satisfies Prisma.TicketSelect;

type TicketDetailRow = Prisma.TicketGetPayload<{ select: typeof DETAIL_SELECT }>;

/** The detail answer of one ticket, mapped field by field from the row (H04). */
export function toTicketDetail(row: TicketDetailRow): ResponseTicketDTO {
    return {
        number: row.number,
        title: row.title,
        description: row.description,
        status: row.status,
        type: row.type,
        category: row.category,
        department: row.department,
        requester: row.requester,
        assignee: row.assignee,
        // S5 reads the history row `rejected` for the reject reason.
        reject_reason: null,
        priority: row.priority,
        target_at: row.target_at,
        // S6 BR23 computes target_mark at the read.
        target_mark: null,
        first_responded_at: row.first_responded_at,
        resolved_at: row.resolved_at,
        close_allowed_at: row.close_allowed_at,
        priority_drop_at: row.next_priority_drop_at,
        no_response_close_at: row.no_response_close_at,
        // S10 BR24 computes both open flags with the business clock.
        no_response_close_open: false,
        close_open: false,
        // S10 reads the history row `closed_no_response` for the close reason.
        close_reason: null,
        // S6 BR16 reads the latest solution entry.
        solution: null,
        version: row.version,
        // S2 actions only (edit, cancel). Later slices add the actions of their endpoints.
        allowed_actions: allowedActions(row.status),
        // The detail is read by the requester of the ticket, the uploader of the create files (data.md → Data rules).
        // A live file is removable while the validator allows `remove` for the status (BR25, BR27).
        attachments: row.attachments.map((item) => toAttachmentItem(item, item.deleted_at === null && allowedActions(row.status).includes("remove"))),
        created_at: row.created_at,
        updated_at: row.updated_at,
    };
}

const categoryRefused = () =>
    new ValidationError("Validasi gagal", [{ code: "custom", path: ["category_id"], message: "Kategori tidak valid" }]);

/** The person row of the session `sub` (flow.md → Access gate, step 6). No row: 403, the person logs in again. */
export async function requirePerson(sub: string) {
    const person = await prisma.person.findUnique({ where: { sub }, select: { id: true, department_id: true } });
    if (!person) throw new ForbiddenError("Profil pengguna belum tersedia. Masuk ulang untuk melanjutkan.");
    return person;
}

/**
 * Read a ticket of this person by its idempotency key. The same hash is a replay: the ticket as it is now (S11).
 * Another hash is a conflict (A2). No ticket gives `null`. A replay skips the category check (BR4, BR26).
 */
async function findReplay(requesterId: string, key: string, hash: string): Promise<ResponseTicketCreateDTO | null> {
    const found = await prisma.ticket.findUnique({
        where: { requester_id_idempotency_key: { requester_id: requesterId, idempotency_key: key } },
        select: { ...DETAIL_SELECT, request_hash: true },
    });
    const decision = decideReplay(found, hash);
    if (!found || decision === "none") return null;
    if (decision === "conflict") {
        throw new ConflictError("Kunci idempotensi sudah dipakai untuk permintaan lain", "IDEMPOTENCY_CONFLICT");
    }
    return { ...toTicketDetail(found), replayed: true };
}

export const ticketNotFound = () => new NotFoundError("Tiket tidak ditemukan", "TICKET_NOT_FOUND");

/** Largest value of the Postgres `integer` column `tickets.number`. A longer number cannot match a row. */
const MAX_TICKET_NUMBER = 2_147_483_647;

/**
 * The search filter of the list (N11, A3). Trim, then drop an optional leading `TKT-` (any case).
 * Match the title (contains, case-insensitive) OR, when the rest is digits only, the number.
 * Prisma `contains` does NOT escape `%`, `_`, or `\` (AC28 showed it: the plan N11 guess was wrong). The text goes into
 * an ILIKE pattern, so `escapeLike` puts a backslash (the Postgres default escape) before each of them.
 * The caller already filters by `requester_id` (S22).
 */
const escapeLike = (text: string): string => text.replace(/[\\%_]/g, (character) => `\\${character}`);

function searchFilter(search: string | undefined): Prisma.TicketWhereInput {
    const trimmed = (search ?? "").trim();
    if (trimmed === "") return {};
    const withoutPrefix = trimmed.replace(/^tkt-/i, "");
    const text = withoutPrefix === "" ? trimmed : withoutPrefix;
    const or: Prisma.TicketWhereInput[] = [{ title: { contains: escapeLike(text), mode: "insensitive" } }];
    if (/^\d+$/.test(text) && Number(text) <= MAX_TICKET_NUMBER) or.push({ number: Number(text) });
    return { OR: or };
}

/** List the own tickets, paged (BR14). Fixed order: `updated_at` descending, then `number` descending (D10). */
export async function listTickets(sub: string, query: QueryTicketDTO): Promise<ResponseTicketListDTO> {
    const person = await requirePerson(sub);
    const where: Prisma.TicketWhereInput = {
        requester_id: person.id,
        ...(query.status ? { status: query.status } : {}),
        ...(query.type ? { type: query.type } : {}),
        ...searchFilter(query.search),
    };
    const { skip, take } = GetPagination(query.page, query.take);
    const [rows, total] = await Promise.all([
        prisma.ticket.findMany({
            where,
            select: { number: true, title: true, status: true, type: true, priority: true, target_at: true, updated_at: true },
            orderBy: [{ updated_at: "desc" }, { number: "desc" }],
            skip,
            take,
        }),
        prisma.ticket.count({ where }),
    ]);
    // S6 BR24 computes target_mark at the read.
    const items = rows.map((row) => ({ ...row, target_mark: null }));
    return { items, total, page: query.page, take, query };
}

/** One own ticket. A ticket of another person and a missing number give the same 404 (BR12, AB10). */
export async function getTicket(sub: string, number: number): Promise<ResponseTicketDTO> {
    const person = await requirePerson(sub);
    const row = await prisma.ticket.findFirst({ where: { number, requester_id: person.id }, select: DETAIL_SELECT });
    if (!row) throw ticketNotFound();
    return toTicketDetail(row);
}

/** A JSON column holds an object for the rows of S2. Anything else reads as no value. */
const asRecord = (value: Prisma.JsonValue | null): Record<string, unknown> | null =>
    typeof value === "object" && value !== null && !Array.isArray(value) ? value : null;

/** The history of one own ticket, oldest first (flow.md → History rows). The actor name is the current one (S1 A6). */
export async function listTicketChanges(sub: string, number: number, query: QueryTicketChangeDTO): Promise<ResponseTicketChangeListDTO> {
    const person = await requirePerson(sub);
    const own = await prisma.ticket.findFirst({ where: { number, requester_id: person.id }, select: { number: true } });
    if (!own) throw ticketNotFound();
    const { skip, take } = GetPagination(query.page, query.take);
    const [rows, total] = await Promise.all([
        prisma.ticketChange.findMany({
            where: { ticket_number: number },
            select: { type: true, version: true, before: true, after: true, created_at: true, actor: { select: { name: true } } },
            orderBy: { version: "asc" },
            skip,
            take,
        }),
        prisma.ticketChange.count({ where: { ticket_number: number } }),
    ]);
    const items = rows.map((row) => ({
        type: row.type,
        version: row.version,
        actor: row.actor,
        before: asRecord(row.before),
        after: asRecord(row.after) ?? {},
        created_at: row.created_at,
    }));
    return { items, total, page: query.page, take, query };
}

/** The active categories for the form fields: a bounded options read of at most 100 rows, no paging (api.md). */
export async function listCategories(sub: string): Promise<ResponseTicketCategoryListDTO> {
    await requirePerson(sub);
    const items = await prisma.category.findMany({
        where: { is_active: true },
        select: { id: true, name: true },
        orderBy: [{ sort_order: "asc" }, { name: "asc" }],
        take: 100,
    });
    return { items };
}

export const staleVersion = () => new ConflictError("Tiket sudah berubah. Muat ulang data.", "STALE_VERSION");

/**
 * Lock the own ticket row and read what the checks need (N4, flow.md → Edit and cancel). Runs inside the transaction.
 * The tagged `FOR UPDATE` selects the number only (D04, D14). No row, or a ticket of another person: 404.
 * After the wait for a lock, the read below sees the version that the other writer committed.
 */
async function lockOwnTicket(tx: Prisma.TransactionClient, number: number, requesterId: string) {
    const locked = await tx.$queryRaw<{ number: number }[]>`
        SELECT number FROM tickets WHERE number = ${number} AND requester_id = ${requesterId} FOR UPDATE`;
    if (locked.length === 0) throw ticketNotFound();
    return tx.ticket.findUniqueOrThrow({
        where: { number },
        select: {
            version: true, status: true, title: true, description: true, type: true,
            category: { select: { id: true, name: true } },
        },
    });
}

/**
 * Edit the four fields of an own `new` ticket (BR28, BR29). One transaction with the row locked.
 * Order of checks: 404, version (409), validator (409), category (422), then the write. A request that changes
 * no value answers with the unchanged ticket and writes nothing (A1). `changed` tells the controller to log.
 */
export async function editTicket(
    sub: string,
    number: number,
    body: RequestTicketEditDTO,
): Promise<{ ticket: ResponseTicketDTO; changed: boolean }> {
    const person = await requirePerson(sub);
    const next = {
        title: body.title.trim(),
        type: body.type,
        category_id: body.category_id.toLowerCase(),
        description: body.description.trim(),
    };

    return prisma.$transaction(async (tx) => {
        const current = await lockOwnTicket(tx, number, person.id);
        if (current.version !== body.version) throw staleVersion();
        transition("edit", current.status);

        // The category may stay as it is, also when it is inactive now (A7). Another category must be active.
        const categoryChanged = next.category_id !== current.category.id;
        const category = categoryChanged
            ? await tx.category.findFirst({ where: { id: next.category_id, is_active: true }, select: { id: true, name: true } })
            : current.category;
        if (!category) throw categoryRefused();

        const before: Record<string, Prisma.InputJsonValue> = {};
        const after: Record<string, Prisma.InputJsonValue> = {};
        if (next.title !== current.title) { before["title"] = current.title; after["title"] = next.title; }
        if (next.description !== current.description) { before["description"] = current.description; after["description"] = next.description; }
        if (next.type !== current.type) { before["type"] = current.type; after["type"] = next.type; }
        if (categoryChanged) {
            before["category"] = { id: current.category.id, name: current.category.name };
            after["category"] = { id: category.id, name: category.name };
        }

        if (Object.keys(after).length === 0) {
            const unchanged = await tx.ticket.findUniqueOrThrow({ where: { number }, select: DETAIL_SELECT });
            return { ticket: toTicketDetail(unchanged), changed: false };
        }

        const updated = await tx.ticket.update({
            where: { number },
            data: {
                title: next.title,
                description: next.description,
                type: next.type,
                category_id: category.id,
                version: { increment: 1 },
            },
            select: DETAIL_SELECT,
        });
        await tx.ticketChange.create({
            data: { ticket_number: number, type: "edited", version: updated.version, actor_id: person.id, before, after },
        });
        return { ticket: toTicketDetail(updated), changed: true };
    }, TX_OPTIONS);
}

/** Cancel an own `new` ticket (BR19, BR20). No reason. One transaction with the row locked, one history row. */
export async function cancelTicket(sub: string, number: number, body: RequestTicketCancelDTO): Promise<ResponseTicketDTO> {
    const person = await requirePerson(sub);

    return prisma.$transaction(async (tx) => {
        const current = await lockOwnTicket(tx, number, person.id);
        if (current.version !== body.version) throw staleVersion();
        const status = transition("cancel", current.status);

        const updated = await tx.ticket.update({
            where: { number },
            data: { status, version: { increment: 1 } },
            select: DETAIL_SELECT,
        });
        await tx.ticketChange.create({
            data: {
                ticket_number: number, type: "cancelled", version: updated.version, actor_id: person.id,
                before: { status: current.status }, after: { status },
            },
        });
        return toTicketDetail(updated);
    }, TX_OPTIONS);
}

/**
 * Create a ticket for the person of the session (N3, flow.md → Create). The server sets the number, the requester,
 * the department, the status, the version, and the times (S10). The ticket row is the idempotency record (S11).
 * Up to 3 files (S3, flow.md → Post): the replay and the category come first, then the file checks, then the puts,
 * then one transaction. A refused file puts no object (AC31). Any failure after the first put deletes the objects (AB12).
 */
export async function createTicket(sub: string, body: RequestTicketCreateDTO, files: readonly UploadedFile[] = []): Promise<ResponseTicketCreateDTO> {
    const person = await requirePerson(sub);
    assertFileCount(files);
    const fields = {
        title: body.title.trim(),
        type: body.type,
        category_id: body.category_id.toLowerCase(),
        description: body.description.trim(),
    };
    const key = body.idempotency_key.toLowerCase();
    const hash = createRequestHash(fields, fileHashParts(files));

    // The read is the fast path of a replay. The unique index is the guard (D13).
    const replay = await findReplay(person.id, key, hash);
    if (replay) return replay;

    const category = await prisma.category.findFirst({ where: { id: fields.category_id, is_active: true }, select: { id: true } });
    if (!category) throw categoryRefused();

    const checked = checkFiles(files);
    const stored = await storeFiles(checked);

    try {
        const created = await prisma.$transaction(async (tx) => {
            const ticket = await tx.ticket.create({
                data: {
                    requester_id: person.id,
                    department_id: person.department_id,
                    category_id: fields.category_id,
                    type: fields.type,
                    title: fields.title,
                    description: fields.description,
                    status: transition("create", null),
                    idempotency_key: key,
                    request_hash: hash,
                },
                select: { number: true, version: true, status: true },
            });
            await tx.ticketChange.create({
                data: { ticket_number: ticket.number, type: "created", version: ticket.version, actor_id: person.id, after: { status: ticket.status } },
            });
            if (stored.length > 0) await tx.ticketAttachment.createMany({ data: attachmentRows(ticket.number, null, stored) });
            // One read after the writes, so the answer lists the files of this request (D09).
            return tx.ticket.findUniqueOrThrow({ where: { number: ticket.number }, select: DETAIL_SELECT });
        }, TX_OPTIONS);
        return { ...toTicketDetail(created), replayed: false };
    } catch (error) {
        // The write did not commit: the objects of this request must go, whatever the cause (AB12, AB5).
        await discardObjects(stored.map((file) => file.object_key));
        // A parallel request with the same key won. Postgres cannot continue a transaction after P2002, so the
        // catch runs outside it. Read the winner, compare the hash, and answer 200 or 409 as in the fast path.
        if (!isPrismaUniqueErrorOn(error, "idempotency_key")) throw error;
        const winner = await findReplay(person.id, key, hash);
        if (!winner) throw error;
        return winner;
    }
}

import type { Prisma } from "@prisma/client";
import prisma from "../../../config/prisma.js";
import { ConflictError, ForbiddenError, ValidationError } from "../../../lib/errors.js";
import { isPrismaUniqueErrorOn } from "../../../lib/prisma-errors.js";
import type { RequestTicketCreateDTO, ResponseTicketCreateDTO, ResponseTicketDTO } from "./ticket.schema.js";
import { allowedActions, createRequestHash, transition } from "./ticket.utils.js";

const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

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
        // S3 reads the files of the create request.
        attachments: [],
        created_at: row.created_at,
        updated_at: row.updated_at,
    };
}

const categoryRefused = () =>
    new ValidationError("Validasi gagal", [{ code: "custom", path: ["category_id"], message: "Kategori tidak valid" }]);

/** The person row of the session `sub` (flow.md → Access gate, step 6). No row: 403, the person logs in again. */
async function requirePerson(sub: string) {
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
    if (!found) return null;
    if (found.request_hash !== hash) {
        throw new ConflictError("Kunci idempotensi sudah dipakai untuk permintaan lain", "IDEMPOTENCY_CONFLICT");
    }
    return { ...toTicketDetail(found), replayed: true };
}

/**
 * Create a ticket for the person of the session (N3, flow.md → Create). The server sets the number, the requester,
 * the department, the status, the version, and the times (S10). The ticket row is the idempotency record (S11).
 */
export async function createTicket(sub: string, body: RequestTicketCreateDTO): Promise<ResponseTicketCreateDTO> {
    const person = await requirePerson(sub);
    const fields = {
        title: body.title.trim(),
        type: body.type,
        category_id: body.category_id.toLowerCase(),
        description: body.description.trim(),
    };
    const key = body.idempotency_key.toLowerCase();
    const hash = createRequestHash(fields);

    // The read is the fast path of a replay. The unique index is the guard (D13).
    const replay = await findReplay(person.id, key, hash);
    if (replay) return replay;

    const category = await prisma.category.findFirst({ where: { id: fields.category_id, is_active: true }, select: { id: true } });
    if (!category) throw categoryRefused();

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
                select: DETAIL_SELECT,
            });
            await tx.ticketChange.create({
                data: { ticket_number: ticket.number, type: "created", version: ticket.version, actor_id: person.id, after: { status: ticket.status } },
            });
            return ticket;
        }, TX_OPTIONS);
        return { ...toTicketDetail(created), replayed: false };
    } catch (error) {
        // A parallel request with the same key won. Postgres cannot continue a transaction after P2002, so the
        // catch runs outside it. Read the winner, compare the hash, and answer 200 or 409 as in the fast path.
        if (!isPrismaUniqueErrorOn(error, "idempotency_key")) throw error;
        const winner = await findReplay(person.id, key, hash);
        if (!winner) throw error;
        return winner;
    }
}

import { Prisma } from "@prisma/client";
import type { TicketStatusDTO } from "@ticketing/shared/enums";
import { scopeCovers, ticketScope } from "@ticketing/shared/rbac/scope";
import prisma from "../../../../config/prisma.js";
import { businessNow } from "../../../../lib/clock.js";
import { jakartaToday } from "../../../../lib/working-time.js";
import { TX_OPTIONS, assertTicketNumber, readHelperIds, requirePerson, ticketNotFound } from "../ticket.service.js";
import type { SessionActor } from "../ticket.utils.js";
import type { ResponseTicketBoardCardDTO, ResponseTicketBoardDTO } from "./board.schema.js";

/**
 * The board of a ticket (docs/modules/ticket/board/flow.md). A board belongs to one ticket and is optional (BR1). Only the IT side reads
 * it: the `board` family of `ticketScope` covers `read-all` and the PIC or a helper with `read-assigned` (BR3). A board write never changes
 * the ticket, its history, or its version (BR20).
 */

type Tx = Prisma.TransactionClient;

/** The ticket facts that decide the scope and the window of one request. The helper ids are read after the lock (ADR 0025). */
type TicketFacts = { number: number; status: TicketStatusDTO; assignee_id: string | null; requester_id: string; helper_ids: string[] };

/** The board changes only while the ticket has a PIC and one of these statuses (BR6). */
const EDITABLE_STATUSES: readonly TicketStatusDTO[] = ["new", "in_progress", "waiting_requester"];
const windowOpen = (ticket: Pick<TicketFacts, "status" | "assignee_id">): boolean =>
    ticket.assignee_id !== null && EDITABLE_STATUSES.includes(ticket.status);

const PERSON_SELECT = { select: { id: true, name: true } } as const;

/** A `@db.Date` column comes back as a UTC midnight. The wire value is the same calendar day as a string, with no time zone step (api.md). */
const dateString = (value: Date): string => value.toISOString().slice(0, 10);

/**
 * The board answer of one ticket, read with the transaction that the caller holds: three queries, the persons joined, no query per row
 * (D09, BR26). `can_edit` is the `boardEdit` family AND the open window (BR5, BR6). `is_late`, `is_member`, and `progress` are computed
 * here and never stored (BR16, BR17, BR18). `now` is one value for the answer.
 */
async function readBoardAnswer(tx: Tx, ticket: TicketFacts, personId: string, session: SessionActor, now: Date): Promise<ResponseTicketBoardDTO> {
    const canEdit = windowOpen(ticket) && scopeCovers(ticketScope(session.keys).boardEdit, personId, ticket);
    const board = await tx.ticketBoard.findUnique({ where: { ticket_number: ticket.number }, select: { created_at: true } });
    if (!board) return { can_edit: canEdit, board: null };
    const order = [{ position: "asc" as const }, { created_at: "asc" as const }, { id: "asc" as const }];
    const columns = await tx.ticketBoardColumn.findMany({
        where: { ticket_number: ticket.number },
        select: { id: true, name: true, position: true, is_done: true },
        orderBy: order,
    });
    const cards = await tx.ticketBoardCard.findMany({
        where: { ticket_number: ticket.number },
        select: {
            id: true, column_id: true, title: true, notes: true, target_date: true, position: true, created_at: true, updated_at: true,
            assignee: PERSON_SELECT, created_by: PERSON_SELECT, updated_by: PERSON_SELECT,
        },
        orderBy: order,
    });
    const doneColumns = new Set(columns.filter((column) => column.is_done).map((column) => column.id));
    const today = jakartaToday(now);
    const members = new Set([...(ticket.assignee_id !== null ? [ticket.assignee_id] : []), ...ticket.helper_ids]);
    const byColumn = new Map<string, ResponseTicketBoardCardDTO[]>();
    for (const card of cards) {
        const targetDate = card.target_date === null ? null : dateString(card.target_date);
        const list = byColumn.get(card.column_id) ?? [];
        list.push({
            id: card.id,
            title: card.title,
            notes: card.notes,
            target_date: targetDate,
            is_late: targetDate !== null && !doneColumns.has(card.column_id) && targetDate < today,
            position: card.position,
            assignee: card.assignee === null ? null : { id: card.assignee.id, name: card.assignee.name, is_member: members.has(card.assignee.id) },
            created_by: card.created_by,
            updated_by: card.updated_by,
            created_at: card.created_at,
            updated_at: card.updated_at,
        });
        byColumn.set(card.column_id, list);
    }
    return {
        can_edit: canEdit,
        board: {
            created_at: board.created_at,
            progress: { done: cards.filter((card) => doneColumns.has(card.column_id)).length, total: cards.length },
            columns: columns.map((column) => ({ ...column, cards: byColumn.get(column.id) ?? [] })),
        },
    };
}

/**
 * The board of one ticket for a reader (`GET /board`, flow.md → Read sequence). One read-only transaction at `RepeatableRead`: the
 * scope, the window, the membership marks, the columns, and the cards come from one snapshot. The read takes no lock. A ticket that is
 * missing and a ticket outside the `board` family give the same 404 (BR3, AB2). The route guard refused a person with no read key.
 */
export async function getBoard(sub: string, number: number, session: SessionActor, now: Date = businessNow()): Promise<ResponseTicketBoardDTO> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    return prisma.$transaction(async (tx) => {
        const row = await tx.ticket.findUnique({ where: { number }, select: { number: true, status: true, assignee_id: true, requester_id: true } });
        if (!row) throw ticketNotFound();
        const ticket: TicketFacts = { ...row, helper_ids: await readHelperIds(tx, number) };
        if (!scopeCovers(ticketScope(session.keys).board, person.id, ticket)) throw ticketNotFound();
        return readBoardAnswer(tx, ticket, person.id, session, now);
    }, { ...TX_OPTIONS, isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

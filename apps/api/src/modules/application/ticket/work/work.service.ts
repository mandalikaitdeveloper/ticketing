import type { Prisma } from "@prisma/client";
import type { TicketStatusDTO } from "@ticketing/shared/enums";
import type { TicketingRole } from "@ticketing/shared/rbac/roles";
import prisma from "../../../../config/prisma.js";
import { ForbiddenError } from "../../../../lib/errors.js";
import { GetPagination } from "../../../../lib/utils/pagination.js";
import { requirePerson, searchFilter } from "../ticket.service.js";
import { actorKindsOf, allowedActions, targetMark } from "../ticket.utils.js";
import type { QueryTicketWorklistDTO, ResponseTicketWorklistDTO } from "./work.schema.js";

/**
 * The work of the assignee on own tickets (S6, flow.md): the worklist "Antrean Saya" and the actions of the worker.
 * The role and the real-key check come from the session snapshot of the request (N5), never from a request value.
 */

/** What the service reads of the session beyond the person: the derived role and the real IT Staff key (`holdsItStaffKey`). */
export type WorkSession = { role: TicketingRole | null; holdsItStaffKey: boolean };

/** The tab statuses (BR1). `status` of the query narrows the tab, and the schema already refused a status outside it (D3). */
const TAB_STATUSES: Record<QueryTicketWorklistDTO["tab"], readonly TicketStatusDTO[]> = {
    active: ["new", "in_progress", "waiting_requester"],
    to_close: ["resolved"],
    history: ["closed", "rejected", "cancelled"],
};

const noItStaffKey = () => new ForbiddenError("Akses antrean kerja memerlukan peran Staf IT");

/** One worklist row: plain columns and two relation reads in the one page query (D09). No description, no ids (H04). */
const WORKLIST_SELECT = {
    number: true,
    title: true,
    status: true,
    priority: true,
    target_at: true,
    resolved_at: true,
    close_allowed_at: true,
    no_response_close_at: true,
    version: true,
    created_at: true,
    updated_at: true,
    requester: { select: { name: true } },
    department: { select: { slug: true, display_name: true } },
} satisfies Prisma.TicketSelect;

/** Order per tab (api.md → List query): Aktif by the nearest target; the others by the latest change. The number breaks a tie (D10). */
const orderOf = (tab: QueryTicketWorklistDTO["tab"]): Prisma.TicketOrderByWithRelationInput[] =>
    tab === "active" ? [{ target_at: "asc" }, { number: "asc" }] : [{ updated_at: "desc" }, { number: "desc" }];

/**
 * The tickets assigned to the person, one tab, paged (BR1, BR2). The gate of the service is the real IT Staff key: the
 * `is_system` bypass of the route is not a key (AC3). The scope is `assignee_id` = the person, so an unassigned ticket
 * shows in no tab (AC2). One page query, one count, and no query per row (D09, T09). `now` is one value for the page (BR23).
 */
export async function listWorklist(
    sub: string,
    query: QueryTicketWorklistDTO,
    session: WorkSession,
    now: Date = new Date(),
): Promise<ResponseTicketWorklistDTO> {
    if (!session.holdsItStaffKey) throw noItStaffKey();
    const person = await requirePerson(sub);
    const where: Prisma.TicketWhereInput = {
        assignee_id: person.id,
        status: query.status !== undefined ? query.status : { in: [...TAB_STATUSES[query.tab]] },
        ...(query.priority ? { priority: query.priority } : {}),
        ...searchFilter(query.search),
    };
    const { skip, take } = GetPagination(query.page, query.take);
    const [rows, total] = await Promise.all([
        prisma.ticket.findMany({ where, select: WORKLIST_SELECT, orderBy: orderOf(query.tab), skip, take }),
        prisma.ticket.count({ where }),
    ]);
    const kinds = actorKindsOf({ role: session.role, personId: person.id, assigneeId: person.id, holdsItStaffKey: session.holdsItStaffKey });
    const items = rows.map((row) => {
        // The CHECK `tickets_assignment_complete` gives every assigned ticket a priority and a target. Null here is a data fault.
        if (row.priority === null || row.target_at === null) throw new Error(`ticket ${row.number} is assigned without a priority or a target`);
        return {
            number: row.number,
            title: row.title,
            status: row.status,
            priority: row.priority,
            target_at: row.target_at,
            target_mark: targetMark({ status: row.status, assigned: true, target_at: row.target_at, resolved_at: row.resolved_at }, now),
            requester: row.requester,
            department: row.department,
            version: row.version,
            allowed_actions: allowedActions({ status: row.status, assigned: true }, kinds),
            close_allowed_at: row.close_allowed_at,
            no_response_close_at: row.no_response_close_at,
            // S10 BR24 computes both open flags with the business clock.
            no_response_close_open: false,
            close_open: false,
            created_at: row.created_at,
            updated_at: row.updated_at,
        };
    });
    return { items, total, page: query.page, take, query };
}

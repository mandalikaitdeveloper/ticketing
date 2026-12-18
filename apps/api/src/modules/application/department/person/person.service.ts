import { Prisma } from "@prisma/client";
import { TICKET_OPEN_STATUSES } from "@ticketing/shared/enums";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import prisma from "../../../../config/prisma.js";
import { holdersOf } from "../../../../lib/persons-holding.js";
import { GetPagination } from "../../../../lib/utils/pagination.js";
import type { PaginatedResponse } from "../../../../types/index.js";
import type { QueryPersonDTO, ResponsePersonDTO } from "./person.schema.js";

const PERSON_SELECT = {
    id: true,
    name: true,
    email: true,
    position: true,
    last_login_at: true,
    department: { select: { slug: true, display_name: true } },
} satisfies Prisma.PersonSelect;

/**
 * Read-only person directory (BR6, BR7, BR16). The login writes the rows (`lib/person-directory.ts`); no endpoint
 * writes a person. Fixed order: name, then id (D10). The item never names `sub`, a key flag, or a permission list (H04).
 */
export const listPersons = async (
    query: QueryPersonDTO,
): Promise<PaginatedResponse<ResponsePersonDTO, QueryPersonDTO>> => {
    const page = Number(query.page ?? 1);
    const { skip, take } = GetPagination(page, Number(query.take ?? 20));
    const where: Prisma.PersonWhereInput = {
        // BR7: every person that held the work key at the last login. No other hide rule (Q12).
        ...(query.it_staff ? holdersOf(PERMISSIONS.ticketing.ticketWork) : {}),
        ...(query.department ? { department: { slug: query.department } } : {}),
        ...(query.search
            ? {
                  OR: [
                      { name: { contains: query.search, mode: "insensitive" } },
                      { email: { contains: query.search, mode: "insensitive" } },
                  ],
              }
            : {}),
    };
    const [rows, total] = await Promise.all([
        prisma.person.findMany({ where, select: PERSON_SELECT, orderBy: [{ name: "asc" }, { id: "asc" }], skip, take }),
        prisma.person.count({ where }),
    ]);

    // A7 and ADR 0025 decision 8: the open tickets of the person as the PIC or as a helper. Derived, never stored. One statement for the page
    // (D09, L132: the ids go in as one array parameter). The two sources are disjoint (the trigger `tickets_pic_not_helper`), so each ticket counts once.
    const openStatuses = Prisma.join(TICKET_OPEN_STATUSES.map((status) => Prisma.sql`${status}::"TicketStatus"`));
    const personIds = rows.map((row) => row.id);
    const openCounts = rows.length === 0
        ? []
        : await prisma.$queryRaw<{ person_id: string; open: number }[]>`
            SELECT pairs.person_id, count(*)::int AS open
            FROM (
                SELECT t.assignee_id AS person_id FROM tickets t
                WHERE t.assignee_id = ANY(${personIds}::text[]) AND t.status IN (${openStatuses})
                UNION ALL
                SELECT h.person_id FROM ticket_helpers h JOIN tickets t ON t.number = h.ticket_number
                WHERE h.person_id = ANY(${personIds}::text[]) AND t.status IN (${openStatuses})
            ) pairs
            GROUP BY pairs.person_id`;
    const openByPerson = new Map(openCounts.map((group) => [group.person_id, group.open]));

    const items = rows.map((row): ResponsePersonDTO => ({
        id: row.id,
        name: row.name,
        email: row.email,
        position: row.position,
        department: row.department,
        last_login_at: row.last_login_at,
        open_tickets: openByPerson.get(row.id) ?? 0,
    }));
    return { items, total, page, take, query };
};

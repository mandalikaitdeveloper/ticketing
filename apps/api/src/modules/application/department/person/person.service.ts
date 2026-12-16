import type { Prisma } from "@prisma/client";
import { TICKET_OPEN_STATUSES } from "@ticketing/shared/enums";
import { deriveRole } from "@ticketing/shared/rbac/roles";
import prisma from "../../../../config/prisma.js";
import { GetPagination } from "../../../../lib/utils/pagination.js";
import type { PaginatedResponse } from "../../../../types/index.js";
import type { QueryPersonDTO, ResponsePersonDTO } from "./person.schema.js";

const PERSON_SELECT = {
    id: true,
    name: true,
    email: true,
    position: true,
    is_system: true,
    holds_requester_key: true,
    holds_it_staff_key: true,
    holds_it_admin_key: true,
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
        // BR7: every person that held the IT Staff key at the last login. No other hide rule (Q12).
        ...(query.it_staff ? { holds_it_staff_key: true } : {}),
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

    // A7: tickets of the person as assignee in an open status. Derived, never stored. One grouped query for the page (D09).
    const openCounts = rows.length === 0
        ? []
        : await prisma.ticket.groupBy({
              by: ["assignee_id"],
              where: { assignee_id: { in: rows.map((row) => row.id) }, status: { in: [...TICKET_OPEN_STATUSES] } },
              _count: { _all: true },
          });
    const openByPerson = new Map(openCounts.map((group) => [group.assignee_id, group._count._all]));

    const items = rows.map((row): ResponsePersonDTO => ({
        id: row.id,
        name: row.name,
        email: row.email,
        position: row.position,
        role: deriveRole(row),
        department: row.department,
        last_login_at: row.last_login_at,
        open_tickets: openByPerson.get(row.id) ?? 0,
    }));
    return { items, total, page, take, query };
};

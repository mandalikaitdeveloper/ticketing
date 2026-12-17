import { Prisma } from "@prisma/client";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import prisma from "../../../../../config/prisma.js";
import { businessNow } from "../../../../../lib/clock.js";
import { holdsKeySql } from "../../../../../lib/persons-holding.js";

/**
 * Write `target_missed` for every active ticket that is late: `target_at < now`, and a target equal to `now` is not late (BR26, ADR 0020
 * decision 3, `isTicketLate`; flow.md → Target job). One set-based statement (D04, D09):
 * the assignee first, then every IT Admin that is not the assignee (BR3, BR4), one row for each person. The IT Admins are fixed
 * at the first run of a target: when any row of that target exists, a later run adds only the assignee (BR5, BR8, D1). The guard
 * reads the rows of the statement snapshot, so it relies on the Redis lock of the worker: two runs at the same moment (a direct
 * call, or a lock that expired) could both write the set of their moment. The retention job can delete the rows of a target
 * that is still late; the next run then writes the current set again (flow.md → Target job). The unique key
 * `(recipient_id, dedupe_key)` with `ON CONFLICT DO NOTHING` makes a second run, a retry, and a parallel run write nothing new
 * (BR7, J03). `waiting_requester` is not selected: the target stops while the ticket waits (AC17).
 *
 * `now` is an argument so a test passes a fixed value. The default is the business clock (S10 BR22). Times are UTC `timestamp`
 * values, so the value goes in as an ISO text cast to `timestamp`, which keeps the zone out of the compare.
 * Returns the number of rows written.
 */
export async function notifyTargetMissed(now: Date = businessNow()): Promise<number> {
    const nowSql = Prisma.sql`${now.toISOString()}::timestamp`;
    return prisma.$executeRaw`
        INSERT INTO notifications (recipient_id, ticket_number, type, audience, dedupe_key)
        SELECT r.recipient_id, t.number, 'target_missed'::"NotificationType", r.audience::"NotificationAudience",
               'target_missed:' || t.number || ':t' || round(extract(epoch FROM t.target_at) * 1000)::bigint
        FROM tickets t
        CROSS JOIN LATERAL (
            SELECT t.assignee_id AS recipient_id, 'assignee' AS audience
            UNION ALL
            SELECT p.id, 'it_admin' FROM persons p
            WHERE ${holdsKeySql(PERMISSIONS.ticketing.ticketAssign, Prisma.sql`p.id`)} AND p.id <> t.assignee_id
              AND NOT EXISTS (
                  SELECT 1 FROM notifications n
                  WHERE n.ticket_number = t.number AND n.type = 'target_missed'::"NotificationType"
                    AND n.dedupe_key = 'target_missed:' || t.number || ':t' || round(extract(epoch FROM t.target_at) * 1000)::bigint
              )
        ) r
        WHERE t.status IN ('new'::"TicketStatus", 'in_progress'::"TicketStatus")
          AND t.assignee_id IS NOT NULL
          AND t.target_at < ${nowSql}
        ON CONFLICT (recipient_id, dedupe_key) DO NOTHING`;
}

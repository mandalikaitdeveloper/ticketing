import prisma from "../../../config/prisma.js";
import { cleanupTickets } from "../ticket.fixture.js";

/** Delete the rows of one test file: the notifications of its persons and tickets first (RESTRICT FKs, L144), then the ticket fixtures. */
export async function cleanupNotifications(prefix: string): Promise<void> {
    const persons = await prisma.person.findMany({ where: { sub: { startsWith: prefix } }, select: { id: true } });
    const ids = persons.map((person) => person.id);
    await prisma.notification.deleteMany({
        where: { OR: [{ recipient_id: { in: ids } }, { staff_id: { in: ids } }, { ticket: { requester_id: { in: ids } } }] },
    });
    await cleanupTickets(prefix);
}

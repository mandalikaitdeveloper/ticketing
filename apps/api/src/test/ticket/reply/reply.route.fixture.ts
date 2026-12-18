import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FIXTURE_START = fileStart();
import { PERMISSIONS } from "../../../lib/permissions.js";
import { createSessionToken } from "../../helpers/session.js";
import { createPerson, presetKeys, type TestPerson } from "../ticket.fixture.js";

/** The accounts of a route test of S3: two Requesters and the callers that the gate refuses (S01, S20). */
export type Who = "rina" | "dani" | "admin" | "staff" | "eka" | "z" | "norole" | "lost" | "ghost";
export const REFUSED: readonly (readonly [string, Who])[] = [
    ["an IT Admin", "admin"], ["an IT Staff", "staff"], ["Eka (Requester and IT Staff keys)", "eka"],
    ["Z (is_system, no key)", "z"], ["a person with no role key", "norole"], ["a person that lost the Requester key", "lost"],
    ["a Requester key with no person row", "ghost"],
] as const;

/** The callers that the reader gate of S6 still refuses (it admits the Requester, the IT Staff, and the IT Admin). */
export const REFUSED_READER: readonly (readonly [string, Who])[] = [
    ["a person with no role key", "norole"], ["a person that lost the Requester key", "lost"],
    ["a Requester key with no person row", "ghost"],
] as const;

export type RouteWorld = { tokens: Record<Who, string>; rina: TestPerson; dani: TestPerson; email: (who: Who) => string };

/** Make the persons and the session tokens once per file. The tokens live as long as the persons (delete tickets, not persons, between tests). */
export async function createRouteWorld(prefix: string): Promise<RouteWorld> {
    const tokens = {} as Record<Who, string>;
    const email = (who: Who) => `${prefix}${who}@test.local`;
    const make = async (who: Who, sub: string, permissions: string[], isSystem = false) => {
        tokens[who] = (await createSessionToken({ sub, email: email(who), permissions, is_system: isSystem })).accessToken;
    };
    const rina = await createPerson(prefix, "rina", { name: "Rina", departmentSlug: `${prefix}gudang` });
    const dani = await createPerson(prefix, "dani", { name: "Dani", departmentSlug: `${prefix}gudang` });
    const lost = await createPerson(prefix, "lost", { name: "Lost" });
    await make("rina", rina.sub, presetKeys({ requester: true }));
    await make("dani", dani.sub, presetKeys({ requester: true }));
    await make("admin", `${prefix}admin-sub`, presetKeys({ it_admin: true }));
    await make("staff", `${prefix}staff-sub`, presetKeys({ it_staff: true }));
    await make("eka", `${prefix}eka-sub`, presetKeys({ requester: true, it_staff: true }));
    await make("z", `${prefix}z-sub`, [], true);
    await make("norole", `${prefix}norole-sub`, [PERMISSIONS.ticketing.activityLogRead]);
    await make("lost", lost.sub, []);
    await make("ghost", `${prefix}ghost-sub`, presetKeys({ requester: true }));
    return { tokens, rina, dani, email };
}

/** Delete the tickets of a prefix and what restricts them, but keep the persons and the sessions. */
export async function clearTickets(prefix: string): Promise<void> {
    const ofPrefix = { ticket: { requester: { sub: { startsWith: prefix } } } };
    // The module is evaluated once per run, so this bound is the first use of the fixture. `storage_cleanup` has no owner column.
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FIXTURE_START } } });
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: prefix } } });
    await prisma.ticketAttachmentLink.deleteMany({ where: { attachment: ofPrefix } });
    await prisma.ticketAttachment.deleteMany({ where: ofPrefix });
    await prisma.ticketReply.deleteMany({ where: ofPrefix });
    await prisma.ticketChange.deleteMany({ where: ofPrefix });
    await prisma.notification.deleteMany({ where: { ticket: { requester: { sub: { startsWith: prefix } } } } });
    await prisma.ticketHelper.deleteMany({ where: ofPrefix });
    await prisma.ticket.deleteMany({ where: { requester: { sub: { startsWith: prefix } } } });
}

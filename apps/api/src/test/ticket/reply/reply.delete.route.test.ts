import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { ResponseTicketAttachmentSchema } from "../../../modules/application/ticket/ticket.schema.js";
import { ResponseTicketReplySchema } from "../../../modules/application/ticket/reply/reply.schema.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { createSessionToken } from "../../helpers/session.js";
import { PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { addHelpers, cleanupTickets, createPerson, insertAttachment, insertReply, insertTicket, presetKeys, seedCategory } from "../ticket.fixture.js";
import { REFUSED, clearTickets, createRouteWorld, type RouteWorld } from "./reply.route.fixture.js";

// T19: the two delete routes (AC2, AC3, AC34 to AC36, AC43 to AC45, AC47 to AC50, AC53, AB1, AB2, AB10, AB16, AB20).
const PREFIX = "trdr-";
const BASE = "/api/app/tickets";

let world: RouteWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

const del = (path: string, token?: string, body?: unknown, raw?: string) =>
    app.request(`${BASE}${path}`, {
        method: "DELETE",
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
        ...(raw !== undefined ? { body: raw } : body === undefined ? {} : { body: JSON.stringify(body) }),
    });
const errorOf = async (res: Response) => res.json() as Promise<{ code: string; message: string }>;
const dataOf = async (res: Response) => (await res.json()).data;

beforeAll(async () => {
    world = await createRouteWorld(PREFIX);
});
beforeEach(async () => {
    fake = installFakeStorage();
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await clearTickets(PREFIX);
});
afterAll(async () => {
    await cleanupTickets(PREFIX);
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

/** A ticket at version 3 with a reply (version 3) that carries one file, and a create file. */
async function setup(status: "new" | "in_progress" | "waiting_requester" | "cancelled" = "new") {
    const ticket = await insertTicket(world.rina, category, { status, version: 3 });
    const reply = await insertReply(ticket, world.rina, { version: 3 });
    const replyFile = await insertAttachment(ticket, { replyId: reply.id });
    const createFile = await insertAttachment(ticket, { position: 1 });
    return { ticket, reply, replyFile, createFile };
}
const replyPath = (number: number, id: string) => `/${number}/replies/${id}`;
const filePath = (number: number, id: string) => `/${number}/attachments/${id}`;

describe("the gate of the two delete routes", () => {
    test("AC3: 401 on each route", async () => {
        const { ticket, reply, replyFile } = await setup();

        expect((await del(replyPath(ticket.number, reply.id), undefined, { version: 3 })).status).toBe(401);
        expect((await del(filePath(ticket.number, replyFile.id), undefined, { version: 3 })).status).toBe(401);
    });

    test.each(REFUSED)("AC2, AB10: 403 for %s on each route, and nothing changes", async (_label, who) => {
        const { ticket, reply, replyFile } = await setup();

        expect((await del(replyPath(ticket.number, reply.id), world.tokens[who], { version: 3 })).status).toBe(403);
        expect((await del(filePath(ticket.number, replyFile.id), world.tokens[who], { version: 3 })).status).toBe(403);
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).deleted_at).toBeNull();
        expect((await prisma.ticketAttachment.findUniqueOrThrow({ where: { id: replyFile.id } })).deleted_at).toBeNull();
        expect(fake.deletes).toEqual([]);
    });

    test("BR38: a helper who also holds the Requester keys gets 404 on each route, for a reply and a file of the PIC and of the own, and nothing changes", async () => {
        const pic = await createPerson(PREFIX, "pic", { name: "Pic", keys: { it_staff: true } });
        const helper = await createPerson(PREFIX, "helper", { name: "Helper", keys: { it_staff: true, requester: true } });
        const token = (await createSessionToken({ sub: helper.sub, email: world.email("eka"), permissions: presetKeys({ requester: true, it_staff: true }) })).accessToken;
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: pic.person.id, version: 3 });
        await addHelpers(ticket, helper);
        const picReply = await insertReply(ticket, pic, { version: 3 });
        const picFile = await insertAttachment(ticket, { replyId: picReply.id });
        const ownReply = await insertReply(ticket, helper, { version: 2 });
        const ownFile = await insertAttachment(ticket, { replyId: ownReply.id });

        for (const reply of [picReply, ownReply]) expect((await del(replyPath(ticket.number, reply.id), token, { version: 3 })).status).toBe(404);
        for (const file of [picFile, ownFile]) expect((await del(filePath(ticket.number, file.id), token, { version: 3 })).status).toBe(404);

        expect(await prisma.ticketReply.count({ where: { ticket_number: ticket.number, deleted_at: null } })).toBe(2);
        expect(await prisma.ticketAttachment.count({ where: { ticket_number: ticket.number, deleted_at: null } })).toBe(2);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(3);
        expect(fake.deletes).toEqual([]);
    });

    test("AB16: a person that lost the Requester key gets 403 and the data stays", async () => {
        const { ticket, reply } = await setup();
        await prisma.personPermission.deleteMany({ where: { person_id: world.rina.person.id } });
        const staleRina = (await createSessionToken({ sub: world.rina.sub, email: world.email("rina"), permissions: [] })).accessToken;
        try {
            expect((await del(replyPath(ticket.number, reply.id), staleRina, { version: 3 })).status).toBe(403);
            expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).body).toBe("Fixture reply");
        } finally {
            await prisma.personPermission.createMany({ data: PRESET_REQUESTER.map((permission_key) => ({ person_id: world.rina.person.id, permission_key })) });
        }
    });
});

describe("DELETE /api/app/tickets/:number/replies/:reply_id", () => {
    test("AC43: 200 with the reply in its deleted state, in the shared schema", async () => {
        const { ticket, reply, replyFile } = await setup();

        const res = await del(replyPath(ticket.number, reply.id), world.tokens.rina, { version: 3 });

        expect(res.status).toBe(200);
        const data = ResponseTicketReplySchema.parse(await dataOf(res));
        expect(data).toMatchObject({ id: reply.id, body: null, removable: false });
        expect(data.deleted_at).toBeInstanceOf(Date);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(4);
        expect(fake.deletes).toEqual([replyFile.object_key]);
    });

    test("AC43, AC51: a reply with a file also deletes the object", async () => {
        const { ticket, reply, replyFile } = await setup();
        fake.objects.set(replyFile.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });

        await del(replyPath(ticket.number, reply.id), world.tokens.rina, { version: 3 });

        expect(fake.deletes).toEqual([replyFile.object_key]);
    });

    test("AC48, AC49: 409 in a final status, 200 in in_progress and waiting_requester", async () => {
        const final = await setup("cancelled");
        const working = await setup("in_progress");

        const refused = await del(replyPath(final.ticket.number, final.reply.id), world.tokens.rina, { version: 3 });
        const ok = await del(replyPath(working.ticket.number, working.reply.id), world.tokens.rina, { version: 3 });

        expect(refused.status).toBe(409);
        expect((await errorOf(refused)).code).toBe("INVALID_STATUS_TRANSITION");
        expect(ok.status).toBe(200);
    });

    test("AC50, AC53: a repeated delete with the new version gives 200, and the old version gives 409", async () => {
        const { ticket, reply } = await setup();
        await del(replyPath(ticket.number, reply.id), world.tokens.rina, { version: 3 });

        const again = await del(replyPath(ticket.number, reply.id), world.tokens.rina, { version: 4 });
        const stale = await del(replyPath(ticket.number, reply.id), world.tokens.rina, { version: 3 });

        expect(again.status).toBe(200);
        expect(stale.status).toBe(409);
        expect((await errorOf(stale)).code).toBe("STALE_VERSION");
    });

    test("AC34, AC35, AC36, AB1, AB2, AB20: another person's reply, ticket, and a mismatched pair give 404 REPLY_NOT_FOUND with one body", async () => {
        const { ticket, reply } = await setup();
        const other = await insertTicket(world.rina, category, { version: 2 });
        const bodies: string[] = [];

        const cases: [string, string | undefined][] = [
            [replyPath(ticket.number, reply.id), world.tokens.dani],
            [replyPath(other.number, reply.id), world.tokens.rina],
            [replyPath(ticket.number, crypto.randomUUID()), world.tokens.rina],
            [replyPath(999_999_020, reply.id), world.tokens.rina],
        ];
        for (const [path, token] of cases) {
            const res = await del(path, token, { version: 3 });
            expect({ path, status: res.status }).toEqual({ path, status: 404 });
            const error = await errorOf(res);
            expect(error.code).toBe("REPLY_NOT_FOUND");
            bodies.push(error.message);
        }
        expect(new Set(bodies).size).toBe(1);
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).deleted_at).toBeNull();
    });

    test("422 for a missing version, an extra key, a version of 0, and an id that is not a UUID or a number that is not a number", async () => {
        const { ticket, reply } = await setup();
        const path = replyPath(ticket.number, reply.id);

        for (const body of [{}, { version: 3, extra: 1 }, { version: 0 }, { version: "3" }]) {
            expect({ body, status: (await del(path, world.tokens.rina, body)).status }).toEqual({ body, status: 422 });
        }
        // No body at all with a JSON content type is a malformed JSON body: the platform answers 400, as on the S2 JSON routes.
        expect((await del(path, world.tokens.rina)).status).toBe(400);
        expect((await del(replyPath(ticket.number, "not-a-uuid"), world.tokens.rina, { version: 3 })).status).toBe(422);
        expect((await del(replyPath(0, reply.id), world.tokens.rina, { version: 3 })).status).toBe(422);
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).deleted_at).toBeNull();
    });

    test("413 above 32 KiB", async () => {
        const { ticket, reply } = await setup();

        const res = await del(replyPath(ticket.number, reply.id), world.tokens.rina, { version: 3, pad: "x".repeat(40_000) });

        expect(res.status).toBe(413);
        expect((await errorOf(res)).code).toBe("PAYLOAD_TOO_LARGE");
    });

    test("S02, BR21, BR30: the activity log writes DELETE only when a row changed, with no text and no name", async () => {
        const { ticket, reply } = await setup();

        await del(replyPath(ticket.number, reply.id), world.tokens.rina, { version: 3 });
        await del(replyPath(ticket.number, reply.id), world.tokens.rina, { version: 4 });

        const rows = await prisma.loggingActivity.findMany({ where: { email: world.email("rina"), activity: "DELETE" } });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.description).toContain(`TKT-${ticket.number}`);
        expect(JSON.stringify(rows)).not.toContain("Fixture reply");
    });
});

describe("DELETE /api/app/tickets/:number/attachments/:attachment_id", () => {
    test("AC44, AC45: 200 for a file of a reply and for a create file, with the item in its deleted state", async () => {
        const { ticket, replyFile, createFile } = await setup();

        const first = await del(filePath(ticket.number, replyFile.id), world.tokens.rina, { version: 3 });
        const second = await del(filePath(ticket.number, createFile.id), world.tokens.rina, { version: 4 });

        expect(first.status).toBe(200);
        expect(second.status).toBe(200);
        const data = ResponseTicketAttachmentSchema.parse(await dataOf(first));
        expect(data).toMatchObject({ id: replyFile.id, original_name: null, removable: false });
        expect(data.deleted_at).toBeInstanceOf(Date);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(5);
    });

    // Work BR17, AC41 (A5): the Requester deletes only the files of an own plain reply and of the create request.
    test("BR17: a file of an own explanation gives 409 INVALID_STATUS_TRANSITION, stays live, and deletes no object", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", version: 3 });
        const explanation = await insertReply(ticket, world.rina, { kind: "explanation", body: "Masih bermasalah", version: 3 });
        const file = await insertAttachment(ticket, { replyId: explanation.id });

        const res = await del(filePath(ticket.number, file.id), world.tokens.rina, { version: 3 });

        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe("INVALID_STATUS_TRANSITION");
        expect((await prisma.ticketAttachment.findUniqueOrThrow({ where: { id: file.id } })).deleted_at).toBeNull();
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(3);
        expect(await prisma.ticketChange.count({ where: { ticket_number: ticket.number, type: "attachment_deleted" } })).toBe(0);
        expect(fake.deletes).toEqual([]);
    });

    test("BR17: an own plain reply file and a create-request file still give 200 on the same ticket", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", version: 3 });
        const plain = await insertReply(ticket, world.rina, { version: 3 });
        await insertReply(ticket, world.rina, { kind: "explanation", body: "Masih bermasalah", version: 2 });
        const plainFile = await insertAttachment(ticket, { replyId: plain.id });
        const createFile = await insertAttachment(ticket, { position: 1 });

        expect((await del(filePath(ticket.number, plainFile.id), world.tokens.rina, { version: 3 })).status).toBe(200);
        expect((await del(filePath(ticket.number, createFile.id), world.tokens.rina, { version: 4 })).status).toBe(200);

        // AC50: a repeat of a plain-reply file delete answers 200 and writes nothing (R4-1 of the CODE review r4).
        const deletesBefore = fake.deletes.length;
        expect((await del(filePath(ticket.number, plainFile.id), world.tokens.rina, { version: 5 })).status).toBe(200);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(5);
        expect(await prisma.ticketChange.count({ where: { ticket_number: ticket.number, type: "attachment_deleted" } })).toBe(2);
        expect(fake.deletes).toHaveLength(deletesBefore);
    });

    test.each([["question", "it_staff"], ["solution", "it_staff"], ["reply", "it_staff"]] as const)(
        "BR17: a file of an IT %s gives the 404 of a missing file, and nothing changes", async (kind, senderRole) => {
            const ticket = await insertTicket(world.rina, category, { status: "in_progress", version: 3 });
            const entry = await insertReply(ticket, world.dani, { kind, senderRole, version: 3 });
            const file = await insertAttachment(ticket, { replyId: entry.id });

            const res = await del(filePath(ticket.number, file.id), world.tokens.rina, { version: 3 });

            expect(res.status).toBe(404);
            expect((await errorOf(res)).code).toBe("ATTACHMENT_NOT_FOUND");
            expect((await prisma.ticketAttachment.findUniqueOrThrow({ where: { id: file.id } })).deleted_at).toBeNull();
            expect(fake.deletes).toEqual([]);
        },
    );

    test("AC48, AC49, AC50, AC53: the status and the version rules, through the route", async () => {
        const final = await setup("cancelled");
        const working = await setup("waiting_requester");

        expect((await del(filePath(final.ticket.number, final.replyFile.id), world.tokens.rina, { version: 3 })).status).toBe(409);
        expect((await del(filePath(working.ticket.number, working.replyFile.id), world.tokens.rina, { version: 3 })).status).toBe(200);
        expect((await del(filePath(working.ticket.number, working.replyFile.id), world.tokens.rina, { version: 4 })).status).toBe(200);
        const stale = await del(filePath(working.ticket.number, working.replyFile.id), world.tokens.rina, { version: 3 });
        expect(stale.status).toBe(409);
        expect((await errorOf(stale)).code).toBe("STALE_VERSION");
    });

    test("AC34, AC35, AC36, AB1, AB2, AB20: another person's file, ticket, and a mismatched pair give 404 ATTACHMENT_NOT_FOUND with one body", async () => {
        const { ticket, replyFile } = await setup();
        const other = await insertTicket(world.rina, category, { version: 2 });
        const bodies: string[] = [];

        const cases: [string, string | undefined][] = [
            [filePath(ticket.number, replyFile.id), world.tokens.dani],
            [filePath(other.number, replyFile.id), world.tokens.rina],
            [filePath(ticket.number, crypto.randomUUID()), world.tokens.rina],
            [filePath(999_999_021, replyFile.id), world.tokens.rina],
        ];
        for (const [path, token] of cases) {
            const res = await del(path, token, { version: 3 });
            expect({ path, status: res.status }).toEqual({ path, status: 404 });
            const error = await errorOf(res);
            expect(error.code).toBe("ATTACHMENT_NOT_FOUND");
            bodies.push(error.message);
        }
        expect(new Set(bodies).size).toBe(1);
    });

    test("422 for a missing version and an extra key; 413 above 32 KiB", async () => {
        const { ticket, replyFile } = await setup();
        const path = filePath(ticket.number, replyFile.id);

        expect((await del(path, world.tokens.rina, {})).status).toBe(422);
        expect((await del(path, world.tokens.rina, { version: 3, extra: 1 })).status).toBe(422);
        expect((await del(path, world.tokens.rina, { version: 3, pad: "x".repeat(40_000) })).status).toBe(413);
    });

    test("S02: the activity log writes DELETE once for a changed row and none for a repeat", async () => {
        const { ticket, replyFile } = await setup();

        await del(filePath(ticket.number, replyFile.id), world.tokens.rina, { version: 3 });
        await del(filePath(ticket.number, replyFile.id), world.tokens.rina, { version: 4 });

        expect(await prisma.loggingActivity.count({ where: { email: world.email("rina"), activity: "DELETE" } })).toBe(1);
    });
});

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { ResponseTicketReplyListSchema } from "../../../modules/application/ticket/reply/reply.schema.js";
import { listReplies as listRepliesWith } from "../../../modules/application/ticket/reply/reply.service.js";
import type { SessionActor } from "../../../modules/application/ticket/ticket.utils.js";
import { ResponseTicketChangeListSchema } from "../../../modules/application/ticket/ticket.schema.js";
import { listTicketChanges } from "../../../modules/application/ticket/ticket.service.js";
import {
    ADMIN_SESSION, REQUESTER_SESSION, STAFF_SESSION, addHelpers, cleanupTickets, createPerson, insertAttachment, insertReply, insertTicket, seedCategory, type TestPerson,
} from "../ticket.fixture.js";

// T15: the thread read (AC12 to AC14, AC40, AC42, AC46, AC63). Prefix `trr-`.
const PREFIX = "trr-";

let rina: TestPerson;
let dani: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

/** A call with no session reads as the Requester (the preset of the first S3 tests). */
const listReplies = (sub: string, number: number, query: Parameters<typeof listRepliesWith>[2], session: SessionActor = REQUESTER_SESSION) =>
    listRepliesWith(sub, number, query, session);

const query = (overrides: { page?: number; take?: number } = {}) => ({ page: 1, take: 20, ...overrides });

beforeEach(async () => {
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}gudang` });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
});

describe("listReplies: helpers (AC96, AB23)", () => {
    test("AC96: a helper reads the thread and the history of the ticket; another IT Staff gets 404 on both", async () => {
        const pic = await createPerson(PREFIX, "pic", { name: "Pic", keys: { it_staff: true } });
        const helper = await createPerson(PREFIX, "helper", { name: "Helper", keys: { it_staff: true } });
        const outsider = await createPerson(PREFIX, "outsider", { name: "Outsider", keys: { it_staff: true } });
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: pic.person.id, version: 3 });
        await addHelpers(ticket, helper);
        await insertReply(ticket, rina, { body: "Satu", version: 2 });

        const thread = await listReplies(helper.sub, ticket.number, query(), STAFF_SESSION);
        const history = await listTicketChanges(helper.sub, ticket.number, { page: 1, take: 20 }, STAFF_SESSION);

        expect(ResponseTicketReplyListSchema.safeParse(thread).success).toBe(true);
        expect(thread.items.map((item) => item.body)).toEqual(["Satu"]);
        expect(ResponseTicketChangeListSchema.safeParse(history).success).toBe(true);
        await expect(listReplies(outsider.sub, ticket.number, query(), STAFF_SESSION)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        await expect(listTicketChanges(outsider.sub, ticket.number, { page: 1, take: 20 }, STAFF_SESSION)).rejects.toMatchObject({ statusCode: 404 });
    });

    test("AC96: a helper loses the thread when removed, and a Requester who is not on the ticket never gets it", async () => {
        const pic = await createPerson(PREFIX, "pic", { name: "Pic", keys: { it_staff: true } });
        const helper = await createPerson(PREFIX, "helper", { name: "Helper", keys: { it_staff: true } });
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: pic.person.id, version: 3 });
        await addHelpers(ticket, helper);
        await listReplies(helper.sub, ticket.number, query(), STAFF_SESSION);

        await prisma.ticketHelper.deleteMany({ where: { ticket_number: ticket.number } });

        await expect(listReplies(helper.sub, ticket.number, query(), STAFF_SESSION)).rejects.toMatchObject({ statusCode: 404 });
        await expect(listReplies(dani.sub, ticket.number, query(), REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 404 });
    });
});

describe("listReplies", () => {
    test("AC12: two replies show the current name of the sender, the role label, and parse with the shared list schema", async () => {
        const ticket = await insertTicket(rina, category, { version: 3 });
        await insertReply(ticket, rina, { body: "Satu", version: 2 });
        await insertReply(ticket, rina, { body: "Dua", version: 3 });
        await prisma.person.update({ where: { id: rina.person.id }, data: { name: "Rina Baru" } });

        const result = await listReplies(rina.sub, ticket.number, query());

        expect(ResponseTicketReplyListSchema.safeParse(result).success).toBe(true);
        expect(result.items.map((item) => [item.body, item.sender.name, item.sender_role])).toEqual([
            ["Satu", "Rina Baru", "requester"], ["Dua", "Rina Baru", "requester"],
        ]);
        expect(result).toMatchObject({ total: 2, page: 1, take: 20, query: { page: 1, take: 20 } });
    });

    test("AC13: oldest first by version, not by the clock", async () => {
        const ticket = await insertTicket(rina, category, { version: 4 });
        await insertReply(ticket, rina, { body: "Ketiga", version: 4, createdAt: new Date("2026-01-01T00:00:00Z") });
        await insertReply(ticket, rina, { body: "Pertama", version: 2, createdAt: new Date("2026-03-01T00:00:00Z") });
        await insertReply(ticket, rina, { body: "Kedua", version: 3, createdAt: new Date("2026-02-01T00:00:00Z") });

        const result = await listReplies(rina.sub, ticket.number, query());

        expect(result.items.map((item) => item.body)).toEqual(["Pertama", "Kedua", "Ketiga"]);
    });

    test("AC14: 21 replies give 20 on page 1 and 1 on page 2, total 21, and the files of the page stay with their reply", async () => {
        const ticket = await insertTicket(rina, category, { version: 22 });
        for (let version = 2; version <= 22; version += 1) {
            const reply = await insertReply(ticket, rina, { body: `Balasan ${version}`, version });
            if (version === 22) await insertAttachment(ticket, { replyId: reply.id, name: "terakhir.png" });
            if (version === 2) await insertAttachment(ticket, { replyId: reply.id, name: "pertama.png" });
        }

        const first = await listReplies(rina.sub, ticket.number, query());
        const second = await listReplies(rina.sub, ticket.number, query({ page: 2 }));

        expect([first.items.length, second.items.length, first.total, second.total]).toEqual([20, 1, 21, 21]);
        expect(first.items[0]?.attachments.map((item) => item.original_name)).toEqual(["pertama.png"]);
        expect(first.items[1]?.attachments).toEqual([]);
        expect(second.items[0]).toMatchObject({ body: "Balasan 22" });
        expect(second.items[0]?.attachments.map((item) => item.original_name)).toEqual(["terakhir.png"]);
    });

    test("take 100 returns up to 100 rows in one page", async () => {
        const ticket = await insertTicket(rina, category, { version: 4 });
        for (const version of [2, 3, 4]) await insertReply(ticket, rina, { version });

        expect((await listReplies(rina.sub, ticket.number, query({ take: 100 }))).items).toHaveLength(3);
    });

    test("the files of a reply come in position order", async () => {
        const ticket = await insertTicket(rina, category, { version: 2 });
        const reply = await insertReply(ticket, rina, { version: 2 });
        await insertAttachment(ticket, { replyId: reply.id, position: 2, name: "b.png" });
        await insertAttachment(ticket, { replyId: reply.id, position: 1, name: "a.png" });
        await insertAttachment(ticket, { name: "create.png" });

        const result = await listReplies(rina.sub, ticket.number, query());

        expect(result.items[0]?.attachments.map((item) => item.original_name)).toEqual(["a.png", "b.png"]);
    });

    test("AC40: a script text and a markup file name return as typed", async () => {
        const ticket = await insertTicket(rina, category, { version: 2 });
        const reply = await insertReply(ticket, rina, { body: "<script>alert(1)</script>", version: 2 });
        await insertAttachment(ticket, { replyId: reply.id, name: "<img src=x onerror=alert(1)>.png" });

        const [item] = (await listReplies(rina.sub, ticket.number, query())).items;

        expect(item?.body).toBe("<script>alert(1)</script>");
        expect(item?.attachments[0]?.original_name).toBe("<img src=x onerror=alert(1)>.png");
    });

    test("AC42: a reply stored at 03:00 UTC returns that instant", async () => {
        const ticket = await insertTicket(rina, category, { version: 2 });
        await insertReply(ticket, rina, { version: 2, createdAt: new Date("2026-12-10T03:00:00.000Z") });

        const [item] = (await listReplies(rina.sub, ticket.number, query())).items;

        expect(item?.created_at.toISOString()).toBe("2026-12-10T03:00:00.000Z");
    });

    test("a deleted reply has no body and a deleted_at mark, a deleted file has no name, and neither is removable (BR26)", async () => {
        const ticket = await insertTicket(rina, category, { version: 3 });
        const reply = await insertReply(ticket, rina, { version: 2, deleted: true });
        const live = await insertReply(ticket, rina, { version: 3 });
        await insertAttachment(ticket, { replyId: live.id, deleted: true });

        const result = await listReplies(rina.sub, ticket.number, query());

        expect(ResponseTicketReplyListSchema.safeParse(result).success).toBe(true);
        const [gone, kept] = result.items;
        expect(gone).toMatchObject({ id: reply.id, body: null, removable: false });
        expect(gone?.deleted_at).toBeInstanceOf(Date);
        expect(kept).toMatchObject({ body: "Fixture reply", removable: true });
        expect(kept?.attachments[0]).toMatchObject({ original_name: null, removable: false });
        expect(kept?.attachments[0]?.deleted_at).toBeInstanceOf(Date);
    });

    test("AC63 setup: a reply of another sender is listed with removable false, also its files", async () => {
        const ticket = await insertTicket(rina, category, { version: 3 });
        await insertReply(ticket, rina, { version: 2, body: "Milik Rina" });
        const foreign = await insertReply(ticket, dani, { version: 3, body: "Milik Dani" });
        await insertAttachment(ticket, { replyId: foreign.id });

        const result = await listReplies(rina.sub, ticket.number, query());

        expect(result.items.map((item) => [item.body, item.removable])).toEqual([["Milik Rina", true], ["Milik Dani", false]]);
        expect(result.items[1]?.attachments[0]?.removable).toBe(false);
    });

    test.each([
        ["new", true], ["in_progress", true], ["waiting_requester", true],
        ["resolved", false], ["closed", false], ["rejected", false], ["cancelled", false],
    ] as const)("removable is true only for a live own item in new, in_progress, or waiting_requester: %s gives %s", async (status, expected) => {
        const ticket = await insertTicket(rina, category, { status, version: 2 });
        const reply = await insertReply(ticket, rina, { version: 2 });
        await insertAttachment(ticket, { replyId: reply.id });

        const [item] = (await listReplies(rina.sub, ticket.number, query())).items;

        expect(item?.removable).toBe(expected);
        expect(item?.attachments[0]?.removable).toBe(expected);
    });

    test("another person's thread and a missing ticket give the same 404 TICKET_NOT_FOUND", async () => {
        const theirs = await insertTicket(dani, category);

        const foreign = await listReplies(rina.sub, theirs.number, query()).catch((error: unknown) => error);
        const missing = await listReplies(rina.sub, 999_999_002, query()).catch((error: unknown) => error);

        expect(foreign).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(missing).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect((foreign as Error).message).toBe((missing as Error).message);
    });

    test("a session sub with no person row gives 403", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(listReplies(`${PREFIX}nobody`, ticket.number, query())).rejects.toMatchObject({ statusCode: 403 });
    });

    test("an empty thread gives an empty page", async () => {
        const ticket = await insertTicket(rina, category);

        expect(await listReplies(rina.sub, ticket.number, query())).toMatchObject({ items: [], total: 0 });
    });

    test("no field names a sender id, a ticket number, a hash, a key, or an object key (H04)", async () => {
        const ticket = await insertTicket(rina, category, { version: 2 });
        const reply = await insertReply(ticket, rina, { version: 2 });
        await insertAttachment(ticket, { replyId: reply.id });

        const text = JSON.stringify(await listReplies(rina.sub, ticket.number, query()));

        for (const secret of ["sender_id", "ticket_number", "request_hash", "idempotency_key", "object_key", "ticket-attachments/"]) expect(text).not.toContain(secret);
    });
});

describe("history rows of S3 (AC46)", () => {
    test("the history holds replied, reply_deleted, and attachment_deleted with actor and time and no text", async () => {
        const ticket = await insertTicket(rina, category, { version: 4 });
        const reply = await insertReply(ticket, rina, { version: 2, body: "Teks rahasia" });
        const file = await insertAttachment(ticket, { replyId: reply.id, name: "nama-rahasia.png" });
        await prisma.ticketChange.createMany({
            data: [
                { ticket_number: ticket.number, type: "replied", version: 2, actor_id: rina.person.id, after: { reply_id: reply.id, attachments: 1 } },
                { ticket_number: ticket.number, type: "attachment_deleted", version: 3, actor_id: rina.person.id, after: { attachment_id: file.id, reply_id: reply.id } },
                { ticket_number: ticket.number, type: "reply_deleted", version: 4, actor_id: rina.person.id, after: { reply_id: reply.id, attachments: 0 } },
            ],
        });

        const result = await listTicketChanges(rina.sub, ticket.number, { page: 1, take: 20 }, REQUESTER_SESSION);

        expect(ResponseTicketChangeListSchema.safeParse(result).success).toBe(true);
        expect(result.items.map((item) => [item.type, item.actor?.name])).toEqual([
            ["created", "Rina"], ["replied", "Rina"], ["attachment_deleted", "Rina"], ["reply_deleted", "Rina"],
        ]);
        const text = JSON.stringify(result.items);
        expect(text).not.toContain("Teks rahasia");
        expect(text).not.toContain("nama-rahasia");
        expect(result.items.every((item) => item.created_at instanceof Date)).toBe(true);
    });
});

describe("listReplies: the kind of an entry (S6 T7)", () => {
    test("an S3 row reads as `reply`, and an IT question reads as `question`", async () => {
        const staff = await createPerson(PREFIX, "staf", { keys: { it_staff: true } });
        const ticket = await insertTicket(rina, category, { status: "waiting_requester", assignee_id: staff.person.id, version: 3 });
        await insertReply(ticket, rina, { body: "Biasa", version: 2 });
        await insertReply(ticket, staff, { body: "Nomor seri?", version: 3, senderRole: "it_staff", kind: "question" });

        const result = await listReplies(rina.sub, ticket.number, query());

        expect(ResponseTicketReplyListSchema.safeParse(result).success).toBe(true);
        expect(result.items.map((item) => [item.body, item.kind, item.sender_role])).toEqual([
            ["Biasa", "reply", "requester"], ["Nomor seri?", "question", "it_staff"],
        ]);
    });
});

describe("listReplies: the reader scope and the S6 items (S6 T12)", () => {
    let s1: TestPerson;
    let s2: TestPerson;
    let admin: TestPerson;
    const notFound = (promise: Promise<unknown>) => expect(promise).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });

    beforeEach(async () => {
        s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
        s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
        admin = await createPerson(PREFIX, "adm", { name: "Admin", keys: { it_admin: true } });
    });

    test("AC7, AB1: S1 reads the thread of an assigned ticket, and gets 404 for a ticket of S2, for an unassigned one, and for a missing one", async () => {
        const mine = await insertTicket(rina, category, { assignee_id: s1.person.id });
        const theirs = await insertTicket(rina, category, { assignee_id: s2.person.id });
        const open = await insertTicket(rina, category);

        expect((await listReplies(s1.sub, mine.number, query(), STAFF_SESSION)).total).toBe(0);
        await notFound(listReplies(s1.sub, theirs.number, query(), STAFF_SESSION));
        await notFound(listReplies(s1.sub, open.number, query(), STAFF_SESSION));
        await notFound(listReplies(s1.sub, 999_999_902, query(), STAFF_SESSION));
    });

    test("AC8, AB3: after a reassign the old assignee gets 404", async () => {
        const ticket = await insertTicket(rina, category, { assignee_id: s1.person.id });
        expect((await listReplies(s1.sub, ticket.number, query(), STAFF_SESSION)).total).toBe(0);

        await prisma.ticket.update({ where: { number: ticket.number }, data: { assignee_id: s2.person.id } });

        await notFound(listReplies(s1.sub, ticket.number, query(), STAFF_SESSION));
    });

    test("AC9: the IT Admin reads the thread of any ticket", async () => {
        const open = await insertTicket(rina, category);

        expect((await listReplies(admin.sub, open.number, query(), ADMIN_SESSION)).total).toBe(0);
    });

    test("S3 stays: Dani gets 404 for the ticket of Rina, and a Requester call keeps the default role", async () => {
        const ticket = await insertTicket(rina, category);

        await notFound(listReplies(dani.sub, ticket.number, query()));
        expect((await listReplies(rina.sub, ticket.number, query())).total).toBe(0);
    });

    test("AC37: the thread holds the four kinds in the order of the version, with the role of each sender", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, version: 5 });
        await insertReply(ticket, s1, { body: "Q", version: 2, senderRole: "it_staff", kind: "question" });
        await insertReply(ticket, rina, { body: "A", version: 3 });
        await insertReply(ticket, s1, { body: "S", version: 4, senderRole: "it_staff", kind: "solution" });
        await insertReply(ticket, rina, { body: "E", version: 5, senderRole: "requester", kind: "explanation" });

        const result = await listReplies(s1.sub, ticket.number, query(), STAFF_SESSION);

        expect(result.items.map((item) => [item.body, item.kind, item.sender_role])).toEqual([
            ["Q", "question", "it_staff"], ["A", "reply", "requester"], ["S", "solution", "it_staff"], ["E", "explanation", "requester"],
        ]);
    });

    test("AC38: the sender names are the current ones, from one read for the whole page", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, version: 4 });
        await insertReply(ticket, s1, { body: "Q", version: 2, senderRole: "it_staff", kind: "question" });
        await insertReply(ticket, rina, { body: "A", version: 3 });
        await insertReply(ticket, s1, { body: "S", version: 4, senderRole: "it_staff", kind: "solution" });
        await prisma.person.update({ where: { id: s1.person.id }, data: { name: "S1 Baru" } });

        const result = await listReplies(rina.sub, ticket.number, query());

        expect(result.items.map((item) => item.sender.name)).toEqual(["S1 Baru", "Rina", "S1 Baru"]);
    });

    test("an IT viewer gets no removable item, and the Requester gets it for an own plain reply only, never for an explanation", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, version: 4 });
        await insertReply(ticket, s1, { body: "IT", version: 2, senderRole: "it_staff" });
        await insertReply(ticket, rina, { body: "Plain", version: 3 });
        await insertReply(ticket, rina, { body: "Explain", version: 4, senderRole: "requester", kind: "explanation" });

        const asRequester = await listReplies(rina.sub, ticket.number, query());
        const asStaff = await listReplies(s1.sub, ticket.number, query(), STAFF_SESSION);

        expect(asRequester.items.map((item) => [item.body, item.removable])).toEqual([["IT", false], ["Plain", true], ["Explain", false]]);
        expect(asStaff.items.every((item) => item.removable === false)).toBe(true);
    });
});

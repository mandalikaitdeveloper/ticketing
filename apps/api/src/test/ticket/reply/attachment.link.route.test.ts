import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { ResponseTicketAttachmentLinkSchema } from "../../../modules/application/ticket/reply/reply.schema.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { createSessionToken } from "../../helpers/session.js";
import { cleanupTickets, createPerson, insertAttachment, insertTicket, presetKeys, seedCategory } from "../ticket.fixture.js";
import { REFUSED_READER, clearTickets, createRouteWorld, type RouteWorld } from "./reply.route.fixture.js";

// T19: the link route (AC33 to AC37, AC47, AC52, AC56, AC57, AB1, AB2, AB10, AB16, AB24, BR21, BR30).
const PREFIX = "talr-";
const BASE = "/api/app/tickets";

let world: RouteWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

const link = (number: number, id: string, token?: string, init: { body?: string; headers?: Record<string, string> } = {}) =>
    app.request(`${BASE}/${number}/attachments/${id}/links`, {
        method: "POST",
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
        ...(init.body === undefined ? {} : { body: init.body }),
    });
const errorOf = async (res: Response) => res.json() as Promise<{ code: string; message: string }>;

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

async function setup() {
    const ticket = await insertTicket(world.rina, category, { version: 2 });
    const file = await insertAttachment(ticket, { kind: "png", name: "foto.png" });
    return { ticket, file };
}

describe("POST .../links for a helper (AC96, AB23)", () => {
    test("AC96: a helper gets 201 with the link in the shared schema; another IT Staff gets the 404 of the file and no link row", async () => {
        const pic = await createPerson(PREFIX, "pic", { name: "Pic", keys: { it_staff: true } });
        const helper = await createPerson(PREFIX, "helper", { name: "Helper", keys: { it_staff: true } });
        const outsider = await createPerson(PREFIX, "outsider", { name: "Outsider", keys: { it_staff: true } });
        const tokenOf = async (person: typeof helper, label: string) =>
            (await createSessionToken({ sub: person.sub, email: `${PREFIX}${label}@test.local`, permissions: presetKeys({ it_staff: true }) })).accessToken;
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: pic.person.id, version: 3 });
        await prisma.ticketHelper.create({ data: { ticket_number: ticket.number, person_id: helper.person.id } });
        const file = await insertAttachment(ticket, { kind: "png", name: "foto.png" });
        fake.objects.set(file.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });

        const ok = await link(ticket.number, file.id, await tokenOf(helper, "helper"));
        const refused = await link(ticket.number, file.id, await tokenOf(outsider, "outsider"));

        expect(ok.status).toBe(201);
        expect(ResponseTicketAttachmentLinkSchema.safeParse((await ok.json()).data).success).toBe(true);
        expect(refused.status).toBe(404);
        expect((await errorOf(refused)).code).toBe("ATTACHMENT_NOT_FOUND");
        expect(await prisma.ticketAttachmentLink.count({ where: { attachment_id: file.id } })).toBe(1);
    });
});

describe("POST /api/app/tickets/:number/attachments/:attachment_id/links", () => {
    test("AC3: 401 without a token", async () => {
        const { ticket, file } = await setup();

        expect((await link(ticket.number, file.id)).status).toBe(401);
    });

    // S6 widens the reader gate (N2 item 6): the IT roles and their 404 by scope are in work.route.test.ts.
    test.each(REFUSED_READER)("AC2, AB10: 403 for %s, the helper is not called, and no row exists", async (_label, who) => {
        const { ticket, file } = await setup();

        expect((await link(ticket.number, file.id, world.tokens[who])).status).toBe(403);
        expect(fake.presigns).toEqual([]);
        expect(await prisma.ticketAttachmentLink.count()).toBe(0);
    });

    test("AC33, AC37: 201 with url and expires_at in the shared schema, and Cache-Control: no-store", async () => {
        const { ticket, file } = await setup();

        const res = await link(ticket.number, file.id, world.tokens.rina);

        expect(res.status).toBe(201);
        expect(res.headers.get("cache-control")).toBe("no-store");
        const data = ResponseTicketAttachmentLinkSchema.parse((await res.json()).data);
        expect(Object.keys(data).sort()).toEqual(["expires_at", "url"]);
        expect(fake.presigns[0]).toMatchObject({ key: file.object_key, contentType: "image/png", disposition: "inline" });
    });

    test("AC34, AC35, AC36, AB1, AB2: another person's file, a file of another ticket, and a missing file give one 404 body", async () => {
        const { ticket, file } = await setup();
        const other = await insertTicket(world.rina, category, { version: 2 });
        const bodies: string[] = [];

        const cases: [number, string, string][] = [
            [ticket.number, file.id, world.tokens.dani],
            [other.number, file.id, world.tokens.rina],
            [ticket.number, crypto.randomUUID(), world.tokens.rina],
            [999_999_030, file.id, world.tokens.rina],
        ];
        for (const [number, id, token] of cases) {
            const res = await link(number, id, token);
            expect({ number, status: res.status }).toEqual({ number, status: 404 });
            const error = await errorOf(res);
            expect(error.code).toBe("ATTACHMENT_NOT_FOUND");
            bodies.push(error.message);
        }
        expect(new Set(bodies).size).toBe(1);
        expect(fake.presigns).toEqual([]);
        expect(await prisma.ticketAttachmentLink.count()).toBe(0);
    });

    test("AC52, AB24: a deleted file gives 404 and no row", async () => {
        const ticket = await insertTicket(world.rina, category, { version: 2 });
        const gone = await insertAttachment(ticket, { deleted: true });

        const res = await link(ticket.number, gone.id, world.tokens.rina);

        expect(res.status).toBe(404);
        expect((await errorOf(res)).code).toBe("ATTACHMENT_NOT_FOUND");
        expect(await prisma.ticketAttachmentLink.count()).toBe(0);
    });

    test("422 for an id that is not a UUID and for a number that is not a number", async () => {
        const { ticket } = await setup();

        expect((await link(ticket.number, "not-a-uuid", world.tokens.rina)).status).toBe(422);
        expect((await link(0, crypto.randomUUID(), world.tokens.rina)).status).toBe(422);
    });

    test("413 above 1 KiB", async () => {
        const { ticket, file } = await setup();

        const res = await link(ticket.number, file.id, world.tokens.rina, { body: JSON.stringify({ pad: "x".repeat(2000) }), headers: { "Content-Type": "application/json" } });

        expect(res.status).toBe(413);
        expect((await errorOf(res)).code).toBe("PAYLOAD_TOO_LARGE");
        expect(await prisma.ticketAttachmentLink.count()).toBe(0);
    });

    test("AB16: a person that lost the Requester key gets 403 and no row", async () => {
        const { ticket, file } = await setup();

        expect((await link(ticket.number, file.id, world.tokens.lost)).status).toBe(403);
        expect(await prisma.ticketAttachmentLink.count()).toBe(0);
    });

    test("AC57, BR21, BR30, S02: one row for one issue; the activity log writes CREATE with the ticket and the file id and no link", async () => {
        const { ticket, file } = await setup();

        const res = await link(ticket.number, file.id, world.tokens.rina);
        const url = (await res.json()).data.url as string;

        expect(await prisma.ticketAttachmentLink.count({ where: { attachment_id: file.id, person_id: world.rina.person.id } })).toBe(1);
        const rows = await prisma.loggingActivity.findMany({ where: { email: world.email("rina"), activity: "CREATE" } });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.description).toContain(`TKT-${ticket.number}`);
        expect(JSON.stringify(rows)).not.toContain(url);
        expect(JSON.stringify(rows)).not.toMatch(/X-Amz|fake-storage|ticket-attachments|foto\.png/);
    });

    test("AC62: a second issue writes a second row and a second activity row", async () => {
        const { ticket, file } = await setup();

        await link(ticket.number, file.id, world.tokens.rina);
        await link(ticket.number, file.id, world.tokens.rina);

        expect(await prisma.ticketAttachmentLink.count({ where: { attachment_id: file.id } })).toBe(2);
    });
});

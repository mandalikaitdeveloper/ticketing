import { afterAll, beforeAll, expect, test } from "bun:test";
import { z } from "zod";
import { TICKET_STATUS } from "@ticketing/shared/enums";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import { ResponseTicketAssigneeListSchema } from "@ticketing/shared/ticket/ticket.schema";
import prisma from "../../config/prisma.js";
import app from "../../app.js";
import { createSessionToken } from "../helpers/session.js";

const { ticketAssign, ticketReadAll, ticketWork, personRead } = PERMISSIONS.ticketing;
const dev = [ticketReadAll, ticketAssign];
const caller = crypto.randomUUID();
const analyst = crypto.randomUUID();
const north = crypto.randomUUID();
const south = crypto.randomUUID();
const solo = crypto.randomUUID();
const ids = [caller, analyst, north, south, solo];
const departments = [crypto.randomUUID(), crypto.randomUUID()] as const;
const sessionSubs = new Set<string>();
const name = "Dwi " + caller.slice(0, 8);

async function request(path: string, perms: string[], sub: string = caller) {
    sessionSubs.add(sub);
    const { accessToken } = await createSessionToken({ sub, email: sub + "@example.test", permissions: perms });
    return app.request("/api/app" + path, { headers: { Authorization: "Bearer " + accessToken } });
}

beforeAll(async () => {
    const category = await prisma.category.findFirstOrThrow({ select: { id: true } });
    await prisma.$transaction(async (tx) => {
        await tx.department.createMany({ data: [
            { id: departments[0], slug: departments[0], display_name: "Utara" },
            { id: departments[1], slug: departments[1], display_name: "Selatan" },
        ] });
        const person = (id: string, name: string, position: string, department_id?: string) => ({
            id, sub: id, name, position, department_id, email: id + "@example.test", is_system: false, last_login_at: new Date(),
        });
        await tx.person.createMany({ data: [
            person(caller, "Pemohon", "DEV"),
            person(analyst, name, "Analis", departments[0]),
            person(north, name.toLowerCase(), "Teknisi", departments[0]),
            person(south, " " + name + " ", "Teknisi", departments[1]),
            person(solo, "Ayu " + caller.slice(0, 8), "Analis", departments[1]),
        ] });
        await tx.personPermission.createMany({ data: ids.map((id) => ({
            person_id: id, permission_key: id === caller ? ticketAssign : ticketWork,
        })) });
        await tx.ticket.createMany({ data: TICKET_STATUS.map((status) => ({
            status, requester_id: caller, category_id: category.id,
            assignee_id: ["new", "in_progress", "waiting_requester"].includes(status) ? analyst : solo,
            type: "incident" as const, title: "Test", description: "Test",
            priority: "high" as const, target_at: new Date(), idempotency_key: crypto.randomUUID(), request_hash: "a".repeat(64),
            ...(status === "waiting_requester" && { waiting_since: new Date() }),
            ...(status === "resolved" && { resolved_at: new Date(), close_allowed_at: new Date(Date.now() + 60_000) }),
        })) });
        const open = await tx.ticket.findFirstOrThrow({ where: { status: "in_progress", requester_id: caller } });
        await tx.ticketHelper.create({ data: { ticket_number: open.number, person_id: north } });
    });
});

// The rows and sessions must not leak into later files of the serial run (for example the assigned view of ticket.queue.service.test.ts).
afterAll(async () => {
    await prisma.$transaction(async (tx) => {
        await tx.ssoSession.deleteMany({ where: { sub: { in: [...sessionSubs] } } });
        await tx.ticketHelper.deleteMany({ where: { OR: [{ person_id: { in: ids } }, { ticket: { requester_id: caller } }] } });
        await tx.ticket.deleteMany({ where: { requester_id: caller } });
        await tx.person.deleteMany({ where: { id: { in: ids } } });
        await tx.department.deleteMany({ where: { id: { in: [...departments] } } });
    });
});

test("the picker requires ticket:assign even for directory readers", async () => {
    expect((await request("/tickets/assignees", [ticketReadAll, personRead])).status).toBe(403);
    expect((await request("/tickets/assignees", [ticketReadAll])).status).toBe(403);
});

test("an assignment permission cannot open the directory or replace a missing person", async () => {
    expect((await request("/persons?it_staff=true", dev)).status).toBe(403);
    expect((await request("/tickets/assignees", dev, crypto.randomUUID())).status).toBe(403);
});

test("DEV sees only eligible workers, open assignments and necessary hints for namesakes", async () => {
    const response = await request("/tickets/assignees", dev);
    expect(response.status).toBe(200);
    const { data } = z.object({ data: ResponseTicketAssigneeListSchema }).parse(await response.json());
    const workers = new Map(data.items.map((worker) => [worker.id, worker]));
    expect(workers.has(caller)).toBe(false);
    expect(workers.get(analyst)).toEqual({ id: analyst, name, staff_hint: "Analis", open_tickets: 3 });
    expect(workers.get(north)?.open_tickets).toBe(1);
    expect(workers.get(north)?.staff_hint).toBe("Teknisi · Utara");
    expect(workers.get(south)?.staff_hint).toBe("Teknisi · Selatan");
    expect(workers.get(solo)).toEqual({ id: solo, name: "Ayu " + caller.slice(0, 8), open_tickets: 0 });
});

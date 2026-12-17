import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "pg";
import { env } from "../../config/env.js";
import prisma from "../../config/prisma.js";
import { ResponseTicketCreateSchema } from "../../modules/application/ticket/ticket.schema.js";
import { createTicket as createTicketAs } from "../../modules/application/ticket/ticket.service.js";
import { createRequestHash } from "../../modules/application/ticket/ticket.utils.js";
import {
    cleanupTickets, REQUESTER_SESSION, createBody, createCategory, createPerson, lockWaiters, seedCategory, waitUntil, withFailingChangeInsert,
    type TestPerson,
} from "./ticket.fixture.js";

// Fixture prefix `tcs-`: cleanup deletes only these rows.
const PREFIX = "tcs-";

let rina: TestPerson;
let dani: TestPerson;
let gita: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

beforeEach(async () => {
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}gudang` });
    gita = await createPerson(PREFIX, "gita", { name: "Gita", departmentSlug: null });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
});

/** Every actor of this file is a Requester: the call passes the Requester session. */
const createTicket = (sub: string, input: Parameters<typeof createTicketAs>[1]) => createTicketAs(sub, input, REQUESTER_SESSION);
const countByKey =(person: TestPerson, key: string) => prisma.ticket.count({ where: { requester_id: person.person.id, idempotency_key: key } });
const historyOf = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });

describe("createTicket", () => {
    test("AC1: status new, own requester, version 1, no priority, one created history row, 4 types", async () => {
        const body = createBody(category.id);
        const result = await createTicket(rina.sub, body);

        expect(ResponseTicketCreateSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({
            status: "new", version: 1, priority: null, target_at: null, replayed: false, title: body.title, type: "incident",
            requester: { id: rina.person.id, name: "Rina" }, category: { id: category.id, is_active: true }, allowed_actions: ["edit", "cancel", "reply", "remove"],
        });
        const history = await historyOf(result.number);
        expect(history).toHaveLength(1);
        expect(history[0]).toMatchObject({ type: "created", version: 1, actor_id: rina.person.id, before: null, after: { status: "new" } });
    });

    test("the answer never names the key, the hash, or the sub (H04)", async () => {
        const result = await createTicket(rina.sub, createBody(category.id));
        const text = JSON.stringify(result);

        for (const secret of ["idempotency_key", "request_hash", "requester_id", rina.sub]) expect(text).not.toContain(secret);
    });

    test("S2 neutral fields of later slices hold their neutral value", async () => {
        const result = await createTicket(rina.sub, createBody(category.id));

        expect(result).toMatchObject({
            assignee: null, reject_reason: null, target_mark: null, first_responded_at: null, resolved_at: null, close_allowed_at: null,
            priority_drop_at: null, no_response_close_at: null, no_response_close_open: false, close_open: false, close_reason: null,
            solution: null, attachments: [],
        });
    });

    test("AC5: a title of 120 and a description of 4000 characters are stored", async () => {
        const result = await createTicket(rina.sub, createBody(category.id, { title: "a".repeat(120), description: "b".repeat(4000) }));

        expect(result.title).toHaveLength(120);
        expect(result.description).toHaveLength(4000);
    });

    test("AC8: the trimmed text is stored (the schema trims; the service stores what it gets after the parse)", async () => {
        const result = await createTicket(rina.sub, createBody(category.id, { title: `${"a".repeat(120)}  ` }));

        expect(result.title).toHaveLength(120);
    });

    test("AC9: one ticket of each of the 4 types, all new", async () => {
        const types = ["incident", "service", "access", "project"] as const;
        const results = [];
        for (const type of types) results.push(await createTicket(rina.sub, createBody(category.id, { type })));

        expect(results.map((item) => item.type)).toEqual([...types]);
        expect(results.every((item) => item.status === "new")).toBe(true);
    });

    test("AC11 and AB14: an inactive category and an unknown id give 422 on category_id and create nothing", async () => {
        const inactive = await createCategory(`${PREFIX}inactive`, false);
        const body = createBody(inactive.id);
        const unknown = createBody(crypto.randomUUID());

        for (const attempt of [body, unknown]) {
            await expect(createTicket(rina.sub, attempt)).rejects.toMatchObject({
                statusCode: 422, code: "VALIDATION_ERROR", details: [expect.objectContaining({ path: ["category_id"] })],
            });
        }
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(0);
    });

    test("AC11: an active category is accepted", async () => {
        const active = await createCategory(`${PREFIX}active`, true);

        expect((await createTicket(rina.sub, createBody(active.id))).category).toMatchObject({ id: active.id, name: `${PREFIX}active` });
    });

    test("AC14: two tickets one after the other give a larger second number", async () => {
        const first = await createTicket(rina.sub, createBody(category.id));
        const second = await createTicket(rina.sub, createBody(category.id));

        expect(second.number).toBeGreaterThan(first.number);
    });

    test("AC15: two parallel creates of two persons give two different numbers", async () => {
        const [a, b] = await Promise.all([createTicket(rina.sub, createBody(category.id)), createTicket(dani.sub, createBody(category.id))]);

        expect(a.number).not.toBe(b.number);
        expect(a.replayed || b.replayed).toBe(false);
    });

    test("AC16: the department stays as it was at creation; a renamed person shows the new name", async () => {
        const created = await createTicket(rina.sub, createBody(category.id));
        const other = await prisma.department.create({ data: { slug: `${PREFIX}finance`, display_name: "Keuangan" } });
        await prisma.person.update({ where: { id: rina.person.id }, data: { department_id: other.id, name: "Rina Baru" } });

        const stored = await prisma.ticket.findUniqueOrThrow({ where: { number: created.number }, include: { department: true, requester: true } });

        expect(created.department).toEqual({ slug: `${PREFIX}gudang`, display_name: "Gudang" });
        expect(stored.department?.slug).toBe(`${PREFIX}gudang`);
        expect(stored.requester.name).toBe("Rina Baru");
    });

    test("AC17: a person with no department creates a ticket with no department", async () => {
        const result = await createTicket(gita.sub, createBody(category.id));

        expect(result.department).toBeNull();
    });

    test("a session sub with no person row gives 403 and creates nothing (flow step 6)", async () => {
        await expect(createTicket(`${PREFIX}nobody`, createBody(category.id))).rejects.toMatchObject({ statusCode: 403 });
    });

    test("AC18: a failed history insert leaves no ticket (N10)", async () => {
        const body = createBody(category.id);

        await withFailingChangeInsert(async () => {
            await expect(createTicket(rina.sub, body)).rejects.toThrow();
        });

        expect(await countByKey(rina, body.idempotency_key)).toBe(0);
        expect(await prisma.ticketChange.count({ where: { actor_id: rina.person.id } })).toBe(0);
    });
});

describe("createTicket idempotency (S11, T08)", () => {
    test("AC40: the same request again gives 200-shape replayed true, the same number, one row", async () => {
        const body = createBody(category.id);
        const first = await createTicket(rina.sub, body);
        const again = await createTicket(rina.sub, body);

        expect(first.replayed).toBe(false);
        expect(again).toMatchObject({ replayed: true, number: first.number });
        expect(await countByKey(rina, body.idempotency_key)).toBe(1);
        expect(await historyOf(first.number)).toHaveLength(1);
    });

    test("AC41 and AB8: parallel identical requests give one ticket, and every answer holds it", async () => {
        const body = createBody(category.id);
        const results = await Promise.all(Array.from({ length: 10 }, () => createTicket(rina.sub, body)));

        expect(new Set(results.map((item) => item.number)).size).toBe(1);
        expect(results.filter((item) => !item.replayed)).toHaveLength(1);
        expect(await countByKey(rina, body.idempotency_key)).toBe(1);
        expect(await historyOf(results[0]!.number)).toHaveLength(1);
    });

    test("AC42 and AB15: the same key with another body gives 409 IDEMPOTENCY_CONFLICT and no second row", async () => {
        const body = createBody(category.id);
        await createTicket(rina.sub, body);

        await expect(createTicket(rina.sub, { ...body, title: "Another title" })).rejects.toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(1);
    });

    test("AC42: parallel requests with the same key and different bodies give one winner and 409 for the rest", async () => {
        const key = crypto.randomUUID();
        const results = await Promise.allSettled([
            createTicket(rina.sub, createBody(category.id, { idempotency_key: key, title: "One" })),
            createTicket(rina.sub, createBody(category.id, { idempotency_key: key, title: "Two" })),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        for (const item of results) if (item.status === "rejected") expect(item.reason).toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
        expect(await countByKey(rina, key)).toBe(1);
    });

    test("AC44 and AB15: the key is scoped per person; Dani gets his own ticket", async () => {
        const body = createBody(category.id);
        const ofRina = await createTicket(rina.sub, body);
        const ofDani = await createTicket(dani.sub, body);

        expect(ofDani.number).not.toBe(ofRina.number);
        expect(ofDani).toMatchObject({ replayed: false, requester: { id: dani.person.id } });
    });

    test("AC60: a replay after an edit answers with the current title", async () => {
        const body = createBody(category.id);
        const first = await createTicket(rina.sub, body);
        await prisma.ticket.update({ where: { number: first.number }, data: { title: "Printer lt 2 rusak", version: 2 } });

        const again = await createTicket(rina.sub, body);

        expect(again).toMatchObject({ replayed: true, number: first.number, title: "Printer lt 2 rusak", version: 2 });
        expect(await countByKey(rina, body.idempotency_key)).toBe(1);
    });

    test("AC61: an edit that lands between the first insert and the replay shows in the replay answer (N10)", async () => {
        const body = createBody(category.id);
        const hash = createRequestHash(body);
        const other = new Client({ connectionString: env.DATABASE_URL });
        await other.connect();
        try {
            // A second connection holds the first insert open, so the service call blocks on the unique index.
            await other.query("BEGIN");
            const { rows } = await other.query<{ number: number }>(
                `INSERT INTO tickets (requester_id, category_id, type, title, description, idempotency_key, request_hash, updated_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, now()) RETURNING number`,
                [rina.person.id, category.id, body.type, body.title, body.description, body.idempotency_key, hash],
            );
            const number = rows[0]!.number;
            await other.query(
                `INSERT INTO ticket_changes (ticket_number, type, version, actor_id, before, after) VALUES ($1, 'created', 1, $2, NULL, '{"status":"new"}'::jsonb)`,
                [number, rina.person.id],
            );

            const pending = createTicket(rina.sub, body).then((value) => ({ value }), (error: unknown) => ({ error }));
            await waitUntil(async () => (await lockWaiters()) > 0);

            await other.query("UPDATE tickets SET title = 'Edited while waiting', version = 2 WHERE number = $1", [number]);
            await other.query("COMMIT");
            const outcome = await pending;

            expect(outcome).toHaveProperty("value");
            expect((outcome as { value: Awaited<ReturnType<typeof createTicket>> }).value).toMatchObject({
                replayed: true, number, title: "Edited while waiting", version: 2,
            });
            expect(await countByKey(rina, body.idempotency_key)).toBe(1);
        } finally {
            await other.query("ROLLBACK").catch(() => undefined);
            await other.end();
        }
    });

    test("AC61: the same race with another body gives 409 after the wait", async () => {
        const body = createBody(category.id);
        const other = new Client({ connectionString: env.DATABASE_URL });
        await other.connect();
        try {
            await other.query("BEGIN");
            await other.query(
                `INSERT INTO tickets (requester_id, category_id, type, title, description, idempotency_key, request_hash, updated_at)
                 VALUES ($1, $2, 'incident', 'Winner', 'Winner text', $3, $4, now())`,
                [rina.person.id, category.id, body.idempotency_key, createRequestHash({ title: "Winner", type: "incident", category_id: category.id, description: "Winner text" })],
            );
            const pending = createTicket(rina.sub, body).then((value) => ({ value }), (error: unknown) => ({ error }));
            await waitUntil(async () => (await lockWaiters()) > 0);
            await other.query("COMMIT");

            expect(await pending).toMatchObject({ error: { statusCode: 409, code: "IDEMPOTENCY_CONFLICT" } });
        } finally {
            await other.query("ROLLBACK").catch(() => undefined);
            await other.end();
        }
    });

    test("AC63: a replay after the category went inactive still answers with the ticket", async () => {
        const temporary = await createCategory(`${PREFIX}temporary`, true);
        const body = createBody(temporary.id);
        const first = await createTicket(rina.sub, body);
        await prisma.category.update({ where: { id: temporary.id }, data: { is_active: false } });

        const again = await createTicket(rina.sub, body);

        expect(again).toMatchObject({ replayed: true, number: first.number });
    });
});

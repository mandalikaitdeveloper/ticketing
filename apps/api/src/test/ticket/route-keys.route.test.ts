import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import app from "../../app.js";
import { PERMISSIONS } from "../../lib/permissions.js";
import { createSessionToken } from "../helpers/session.js";
import { cleanupTickets, createPerson, type TestPerson } from "./ticket.fixture.js";
import { ROUTE_KEY_TABLE, type RouteKeyRow } from "./ticket-route-keys.table.js";

// README BR18, AC23: for every row of the route-key table, the route answers 401 with no token, 403 with a token that holds no key
// (`is_system` false, never a super-admin, L054), and passes the guard with a token that holds exactly the keys of the row.
// The scope cases live in the test file of each module (README BR3 to BR5).

const PREFIX = "rkt-";
const BASE = "/api/app";
const UUID = "00000000-0000-4000-8000-000000000000";

const keyOf = (leaf: string): string => (PERMISSIONS.ticketing as Record<string, string>)[leaf] as string;
const urlOf = (row: RouteKeyRow): string => {
    const path = row.path
        .replace(":number", "1")
        .replace(":reply_id", UUID)
        .replace(":column_id", UUID)
        .replace(":card_id", UUID)
        .replace(":attachment_id", UUID)
        .replace(":id", UUID)
        .replace(":jobId", "no-such-job")
        .replace(":code", "no-such-client")
        .replace(":prefix", "no-such-prefix")
        .replace(":date", "2026-01-01")
        .replace(":slug", "no-such-department");
    return `${BASE}${row.prefix}${path === "/" ? "" : path}`;
};
const call = (row: RouteKeyRow, token?: string): Promise<Response> =>
    Promise.resolve(app.request(urlOf(row), { method: row.method, headers: token ? { Authorization: `Bearer ${token}` } : {} }));

let holder: TestPerson;
const tokenOf = async (permissions: string[], sub: string) => (await createSessionToken({ sub, email: `${sub}@test.local`, permissions, is_system: false })).accessToken;

beforeAll(async () => {
    holder = await createPerson(PREFIX, "holder", { keys: {}, extraKeys: [] });
});

afterAll(async () => {
    await cleanupTickets(PREFIX);
});

describe("every row of the route-key table (BR18, AC23)", () => {
    test("no token gives 401", async () => {
        for (const row of ROUTE_KEY_TABLE) {
            const res = await call(row);
            expect({ route: `${row.method} ${urlOf(row)}`, status: res.status }).toEqual({ route: `${row.method} ${urlOf(row)}`, status: 401 });
        }
    });

    test("a token with no key gives 403, whatever the scope of the route", async () => {
        const token = await tokenOf([], holder.sub);
        for (const row of ROUTE_KEY_TABLE) {
            const res = await call(row, token);
            expect({ route: `${row.method} ${urlOf(row)}`, status: res.status }).toEqual({ route: `${row.method} ${urlOf(row)}`, status: 403 });
        }
    });

    test("a token with a key of another feature gives 403 (the key of the row is not implied by any other)", async () => {
        // Two foreign tokens, so that every row meets one key that is not its own.
        const foreign = [await tokenOf([keyOf("activityLogRead")], holder.sub), await tokenOf([keyOf("personRead")], holder.sub)];
        for (const row of ROUTE_KEY_TABLE) {
            const own = row.keys.map(keyOf);
            const token = own.includes(keyOf("activityLogRead")) ? (foreign[1] as string) : (foreign[0] as string);
            const res = await call(row, token);
            expect({ route: `${row.method} ${urlOf(row)}`, status: res.status }).toEqual({ route: `${row.method} ${urlOf(row)}`, status: 403 });
        }
    });

    test("a token with each single key of the row passes the guard (any status but 401 and 403)", async () => {
        for (const row of ROUTE_KEY_TABLE) {
            for (const leaf of row.keys) {
                const person = await createPerson(PREFIX, `p-${leaf}`, { keys: {}, extraKeys: [keyOf(leaf)] });
                const res = await call(row, await tokenOf([keyOf(leaf)], person.sub));
                expect({ route: `${row.method} ${urlOf(row)} with ${leaf}`, passed: res.status !== 401 && res.status !== 403 }).toEqual({
                    route: `${row.method} ${urlOf(row)} with ${leaf}`,
                    passed: true,
                });
            }
        }
    });
});

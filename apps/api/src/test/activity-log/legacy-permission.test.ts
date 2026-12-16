import { beforeAll, describe, expect, test } from "bun:test";

const app = (await import("../../app.js")).default;
const { createSessionToken } = await import("../helpers/session.js");

// A DRP key never opens a Ticketing route (ADR 0011 item 2, plan AC3). This file keeps the old key on purpose.
let legacyToken: string;
let ticketingToken: string;

beforeAll(async () => {
    legacyToken = (await createSessionToken({ permissions: ["drp:activity-log:read"], email: "legacy-key@test.local" })).accessToken;
    ticketingToken = (await createSessionToken({ permissions: ["ticketing:activity-log:read"], email: "new-key@test.local" })).accessToken;
});

describe("legacy DRP permission keys", () => {
    test("a non-system token with drp:activity-log:read gets 403 on the activity log list", async () => {
        const res = await app.request("/api/app/activity-logs", { headers: { Authorization: `Bearer ${legacyToken}` } });

        expect(res.status).toBe(403);
    });

    test("the same token with ticketing:activity-log:read gets 200", async () => {
        const res = await app.request("/api/app/activity-logs", { headers: { Authorization: `Bearer ${ticketingToken}` } });

        expect(res.status).toBe(200);
    });
});

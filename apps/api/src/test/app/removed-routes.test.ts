import { beforeAll, describe, expect, test } from "bun:test";

const app = (await import("../../app.js")).default;
const { createSessionToken } = await import("../helpers/session.js");

// The four catalog modules of the DRP foundation are gone in Ticketing (ADR 0011 item 5, plan AC5).
const REMOVED_PATHS = ["/api/app/finished-goods", "/api/app/warehouses", "/api/app/outlets", "/api/app/fg-grouping"];

let readerToken: string;

beforeAll(async () => {
    // A non-system token that would have passed the old read guards, plus the control route key.
    readerToken = (await createSessionToken({
        permissions: [
            "ticketing:finished-goods:read",
            "ticketing:warehouse:read",
            "ticketing:outlet:read",
            "ticketing:fg-grouping:read",
            "ticketing:activity-log:read",
        ],
        email: "removed-routes@test.local",
    })).accessToken;
});

describe("removed catalog routes of the DRP foundation", () => {
    for (const path of REMOVED_PATHS) {
        test(`answers 404 on ${path} with a session that holds its old read key`, async () => {
            const res = await app.request(path, { headers: { Authorization: `Bearer ${readerToken}` } });

            expect(res.status).toBe(404);
        });

        test(`answers 401 on ${path} without a session`, async () => {
            const res = await app.request(path);

            expect(res.status).toBe(401);
        });
    }

    test("keeps the activity log list as the control route", async () => {
        const res = await app.request("/api/app/activity-logs", { headers: { Authorization: `Bearer ${readerToken}` } });

        expect(res.status).toBe(200);
    });
});

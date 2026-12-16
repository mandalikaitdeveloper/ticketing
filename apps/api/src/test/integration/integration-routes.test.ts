import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { flushRedis } from "../setup.js";
import { cleanupIntegrationClients, createIntegrationClientWithKey } from "./integration.fixture.js";
import { INTEGRATION_TEST_ROUTE, integrationTestApp } from "./integration.test-route.js";

const app = integrationTestApp();

beforeEach(async () => {
    await cleanupIntegrationClients();
    await flushRedis();
});
afterAll(cleanupIntegrationClients);

describe("/api/integration/v1 router", () => {
    test("answers 401 to a request without an API key", async () => {
        const res = await app.request(INTEGRATION_TEST_ROUTE);

        expect(res.status).toBe(401);
        expect(await res.json()).toMatchObject({ code: "INTEGRATION_UNAUTHORIZED" });
    });

    test("answers 401 to a request with an unknown API key", async () => {
        const res = await app.request(INTEGRATION_TEST_ROUTE, { headers: { Authorization: "Bearer nope" } });

        expect(res.status).toBe(401);
    });

    test("serves a request with a valid API key through the per-client rate limit", async () => {
        const { authHeader } = await createIntegrationClientWithKey({ code: "router" });

        const res = await app.request(INTEGRATION_TEST_ROUTE, { headers: authHeader });

        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ code: "it_router" });
    });
});

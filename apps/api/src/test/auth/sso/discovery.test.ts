import { beforeEach, describe, expect, setSystemTime, test, afterEach } from "bun:test";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { redisClient } from "../../../config/redis.js";
import { DISCOVERY_FAILURE_TTL_MS, oidcHttp } from "../../../modules/auth/sso/sso.shared.js";
import { errorUrl, startLogin, useFakeProvider } from "./helpers.js";
import type { FakeProvider } from "./fake-provider.js";

// Review M3: a failed ERP discovery is cached for a few seconds, so a burst makes one outbound call.
let provider: FakeProvider;
let fetches = 0;

beforeEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { started_at: { gte: FILE_START } } });
    await redisClient.flushdb();
    provider = await useFakeProvider();
    fetches = 0;
    const inner = oidcHttp.fetch;
    oidcHttp.fetch = (url, init) => {
        fetches += 1;
        return inner(url, init);
    };
});
afterEach(() => setSystemTime());

describe("failed discovery cache", () => {
    test("20 parallel logins while ERP is down make one fetch and all answer provider_error", async () => {
        provider.state.networkDown = true;

        const results = await Promise.all(Array.from({ length: 20 }, () => startLogin()));

        expect(fetches).toBe(1);
        for (const { res } of results) expect(res.headers.get("location")).toBe(errorUrl("provider_error"));
    });

    test("20 sequential logins inside the window make one fetch", async () => {
        provider.state.networkDown = true;

        for (let i = 0; i < 20; i += 1) await startLogin();

        expect(fetches).toBe(1);
    });

    test("tries again after the window, and recovers when ERP is back", async () => {
        provider.state.networkDown = true;
        await startLogin();
        provider.state.networkDown = false;
        expect((await startLogin()).res.headers.get("location")).toBe(errorUrl("provider_error"));

        setSystemTime(new Date(Date.now() + DISCOVERY_FAILURE_TTL_MS + 1000));
        const after = await startLogin();

        expect(after.authorize?.pathname).toEndWith("/authorize");
        expect(DISCOVERY_FAILURE_TTL_MS).toBeGreaterThanOrEqual(5000);
        expect(DISCOVERY_FAILURE_TTL_MS).toBeLessThanOrEqual(10_000);
    });
});

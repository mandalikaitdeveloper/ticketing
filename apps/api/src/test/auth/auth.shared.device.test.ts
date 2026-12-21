import { afterEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { env } from "../../config/env.js";
import { getDevice } from "../../modules/auth/auth.shared.js";
import { peer } from "../helpers/peer.js";

// Plan docs/plans/2026-12-21-rate-limit-proxy-ip.md: BR7, AC13. The session device IP is the client address.
const previous = env.TRUSTED_PROXIES;
afterEach(() => { env.TRUSTED_PROXIES = previous; });

const app = new Hono();
app.get("/device", (c) => c.json(getDevice(c)));

describe("getDevice", () => {
    test("AC13: the device IP is the client address behind a trusted proxy", async () => {
        env.TRUSTED_PROXIES = "loopback,uniquelocal";

        const res = await app.request("/device", { headers: { "X-Forwarded-For": "198.51.100.9", "User-Agent": "UAT" } }, peer("172.18.0.3"));

        expect(await res.json()).toEqual({ ip: "198.51.100.9", userAgent: "UAT" });
    });

    test("an untrusted peer keeps its own address", async () => {
        env.TRUSTED_PROXIES = "loopback,uniquelocal";

        const res = await app.request("/device", { headers: { "X-Forwarded-For": "198.51.100.9" } }, peer("203.0.113.7"));

        expect(((await res.json()) as { ip: string }).ip).toBe("203.0.113.7");
    });

    test("without connection info the device IP stays 127.0.0.1", async () => {
        env.TRUSTED_PROXIES = "loopback";

        const res = await app.request("/device", { headers: { "X-Forwarded-For": "198.51.100.9" } });

        expect(((await res.json()) as { ip: string }).ip).toBe("127.0.0.1");
    });
});

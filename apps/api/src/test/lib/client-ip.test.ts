import { afterEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { env } from "../../config/env.js";
import { clientIp } from "../../lib/client-ip.js";
import { peer } from "../helpers/peer.js";

// Plan docs/plans/2026-12-21-rate-limit-proxy-ip.md: BR1-BR2, BR7 (AC1-AC4). The pure walk is covered by trusted-proxies.test.ts.
const previous = env.TRUSTED_PROXIES;
afterEach(() => { env.TRUSTED_PROXIES = previous; });

const app = new Hono();
app.get("/ip", (c) => c.text(clientIp(c)));
const ask = async (address: string, forwarded?: string): Promise<string> =>
    (await app.request("/ip", forwarded === undefined ? {} : { headers: { "X-Forwarded-For": forwarded } }, peer(address))).text();

describe("clientIp(c)", () => {
    test("AC1: with an empty list the header is ignored", async () => {
        env.TRUSTED_PROXIES = "";

        expect(await ask("203.0.113.7", "198.51.100.9")).toBe("203.0.113.7");
    });

    test("AC2: a peer outside the list keeps its own address when it forges the header", async () => {
        env.TRUSTED_PROXIES = "loopback,uniquelocal";

        expect(await ask("203.0.113.7", "198.51.100.9")).toBe("203.0.113.7");
    });

    test("AC3: a trusted peer passes the client address on", async () => {
        env.TRUSTED_PROXIES = "loopback,uniquelocal";

        expect(await ask("172.18.0.3", "198.51.100.9")).toBe("198.51.100.9");
        expect(await ask("::ffff:172.18.0.3", "6.6.6.6, 198.51.100.9")).toBe("198.51.100.9");
    });

    test("the list is read at call time, so a changed value takes effect", async () => {
        env.TRUSTED_PROXIES = "";
        expect(await ask("172.18.0.3", "198.51.100.9")).toBe("172.18.0.3");

        env.TRUSTED_PROXIES = "172.18.0.0/16";
        expect(await ask("172.18.0.3", "198.51.100.9")).toBe("198.51.100.9");
    });

    test("without connection info the address is 127.0.0.1 and the header is ignored", async () => {
        env.TRUSTED_PROXIES = "loopback";
        const res = await app.request("/ip", { headers: { "X-Forwarded-For": "198.51.100.9" } });

        expect(await res.text()).toBe("127.0.0.1");
    });
});

import { describe, expect, test } from "bun:test";
import { normalizeIp, parseTrustedProxies, resolveClientIp } from "../../lib/trusted-proxies.js";

// Plan docs/plans/2026-12-21-rate-limit-proxy-ip.md: BR1-BR6, AC1-AC11, AB1-AB5.
const PRESETS = parseTrustedProxies("loopback,uniquelocal");
const NONE = parseTrustedProxies("");

describe("resolveClientIp: untrusted peer (BR1)", () => {
    test("AC1: an empty list ignores the header", () => {
        expect(resolveClientIp("203.0.113.7", "198.51.100.9", NONE)).toBe("203.0.113.7");
    });
    test("AC2: a peer outside the list ignores a forged header", () => {
        expect(resolveClientIp("203.0.113.7", "198.51.100.9", PRESETS)).toBe("203.0.113.7");
    });
    test("an unknown peer is never trusted", () => {
        expect(resolveClientIp(undefined, "198.51.100.9", PRESETS)).toBe("127.0.0.1");
    });
});

describe("resolveClientIp: trusted peer (BR2-BR4)", () => {
    test("AC3: one entry is the client", () => {
        expect(resolveClientIp("172.18.0.3", "198.51.100.9", PRESETS)).toBe("198.51.100.9");
    });
    test("AC4: the right-most untrusted entry wins over a forged left entry", () => {
        expect(resolveClientIp("172.18.0.3", "6.6.6.6, 198.51.100.9, 172.18.0.5", PRESETS)).toBe("198.51.100.9");
    });
    test("AC5: lines are joined and entries are trimmed", () => {
        expect(resolveClientIp("172.18.0.3", "6.6.6.6,  198.51.100.9 ", PRESETS)).toBe("198.51.100.9");
    });
    test("AC6: a bad right-most entry gives the peer", () => {
        expect(resolveClientIp("172.18.0.3", "6.6.6.6, not-an-ip", PRESETS)).toBe("172.18.0.3");
    });
    test("AC6: a bad entry stops the walk at the last trusted entry examined", () => {
        expect(resolveClientIp("172.18.0.3", "6.6.6.6, not-an-ip, 172.18.0.5", PRESETS)).toBe("172.18.0.5");
    });
    test("a port, a bracket, a zone id, or a CIDR is a bad entry", () => {
        for (const bad of ["198.51.100.9:443", "[2001:db8::1]", "fe80::1%eth0", "198.51.100.0/24", "01.2.3.4"]) {
            expect(resolveClientIp("172.18.0.3", `6.6.6.6, ${bad}`, PRESETS)).toBe("172.18.0.3");
        }
    });
    test("AC7: a missing or empty header gives the peer", () => {
        expect(resolveClientIp("172.18.0.3", null, PRESETS)).toBe("172.18.0.3");
        expect(resolveClientIp("172.18.0.3", undefined, PRESETS)).toBe("172.18.0.3");
        expect(resolveClientIp("172.18.0.3", "", PRESETS)).toBe("172.18.0.3");
        expect(resolveClientIp("172.18.0.3", " , ", PRESETS)).toBe("172.18.0.3");
    });
    test("AC8: a list of trusted entries gives the left-most entry", () => {
        expect(resolveClientIp("172.18.0.3", "192.168.1.5", PRESETS)).toBe("192.168.1.5");
        expect(resolveClientIp("172.18.0.3", "10.0.0.99, 192.168.1.5", PRESETS)).toBe("10.0.0.99");
    });
    test("AC8: an untrusted entry wins over the left-most rule", () => {
        expect(resolveClientIp("127.0.0.1", "10.0.0.99", parseTrustedProxies("loopback"))).toBe("10.0.0.99");
    });
});

describe("addresses: IPv6 and IPv4-mapped IPv6 (BR5)", () => {
    test("AC9: IPv6 text is lower-case and compressed", () => {
        const trusted = parseTrustedProxies("2001:db8::/32");
        expect(resolveClientIp("2001:db8::1", "2001:4860:AAAA::0001", trusted)).toBe("2001:4860:aaaa::1");
    });
    test("AC9: an IPv6 client inside the trusted range is skipped, the next one wins", () => {
        const trusted = parseTrustedProxies("2001:db8::/32");
        expect(resolveClientIp("2001:db8::1", "2001:4860::8888, 2001:DB8:AAAA::0001", trusted)).toBe("2001:4860::8888");
    });
    test("AC10: a mapped peer matches an IPv4 range and a mapped client is dotted IPv4", () => {
        expect(resolveClientIp("::ffff:172.18.0.3", "::ffff:198.51.100.9", PRESETS)).toBe("198.51.100.9");
    });
    test("AC10: an IPv6 peer in fc00::/7 is trusted", () => {
        expect(resolveClientIp("fd00::1", "2001:4860::8888", parseTrustedProxies("fc00::/7"))).toBe("2001:4860::8888");
    });
    test("the peer text is normalized when it is returned", () => {
        expect(resolveClientIp("::ffff:203.0.113.7", null, PRESETS)).toBe("203.0.113.7");
        expect(resolveClientIp("2001:DB8::0001", null, PRESETS)).toBe("2001:db8::1");
    });
    test("a zone id on the peer address is dropped, so a link-local peer keeps its own bucket", () => {
        expect(resolveClientIp("fe80::1%en0", null, PRESETS)).toBe("fe80::1");
        expect(resolveClientIp("fe80::1%en0", "198.51.100.9", parseTrustedProxies("linklocal"))).toBe("198.51.100.9");
    });
    test("normalizeIp rejects text that is not a bare address", () => {
        expect(normalizeIp("1.2.3.4")).toBe("1.2.3.4");
        expect(normalizeIp("::ffff:1.2.3.4")).toBe("1.2.3.4");
        for (const bad of ["", "banana", "1.2.3.4:80", "[::1]", "fe80::1%eth0", "1.2.3.0/24", " 1.2.3.4", "1.2.3"]) {
            expect(normalizeIp(bad)).toBeNull();
        }
    });
});

describe("parseTrustedProxies (BR6)", () => {
    test("AC11: accepted lists", () => {
        expect(() => parseTrustedProxies("loopback, uniquelocal")).not.toThrow();
        expect(() => parseTrustedProxies("linklocal")).not.toThrow();
        expect(() => parseTrustedProxies("203.0.113.9")).not.toThrow();
        expect(() => parseTrustedProxies("2001:db8::/32,10.0.0.0/8")).not.toThrow();
        expect(() => parseTrustedProxies("")).not.toThrow();
        expect(() => parseTrustedProxies("   ")).not.toThrow();
    });
    test("AC11: a bad entry throws and names the entry", () => {
        const bad = ["10.0.0.0/33", "10.0.0.1/abc", "10.0.0.1/", "0.0.0.0/0", "::/0", "::ffff:0.0.0.0/96", "banana", "Loopback", "2001:db8::/129", "10.0.0.1/-1", "10.0.0.1/08x"];
        for (const entry of bad) {
            expect(() => parseTrustedProxies(`loopback,${entry}`)).toThrow(entry);
        }
    });
    test("a single address means /32 or /128", () => {
        const trusted = parseTrustedProxies("203.0.113.9,2001:db8::9");
        expect(trusted.has("203.0.113.9")).toBe(true);
        expect(trusted.has("203.0.113.10")).toBe(false);
        expect(trusted.has("2001:db8::9")).toBe(true);
        expect(trusted.has("2001:db8::a")).toBe(false);
    });
    test("presets cover their ranges", () => {
        const trusted = parseTrustedProxies("loopback,linklocal,uniquelocal");
        for (const ip of ["127.0.0.1", "127.9.9.9", "::1", "169.254.1.1", "fe80::1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.0.1", "fc00::1", "fdff::1"]) {
            expect(trusted.has(ip)).toBe(true);
        }
        for (const ip of ["172.32.0.1", "172.15.255.255", "11.0.0.1", "192.169.0.1", "8.8.8.8", "2001:4860::8888"]) {
            expect(trusted.has(ip)).toBe(false);
        }
    });
    test("isEmpty tells an empty list", () => {
        expect(NONE.isEmpty).toBe(true);
        expect(PRESETS.isEmpty).toBe(false);
    });
});

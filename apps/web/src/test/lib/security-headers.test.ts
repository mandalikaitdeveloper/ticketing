import { describe, expect, it } from "vitest";
import { buildSecurityHeaders, generateNonce, resolveApiOrigin } from "@/lib/security-headers";

const NONCE = "dGVzdC1ub25jZS0xMjM0NQ==";

function directives(csp: string): Map<string, string[]> {
  return new Map(
    csp
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...values] = part.split(/\s+/);
        return [name, values] as const;
      }),
  );
}

describe("buildSecurityHeaders", () => {
  it("sets the six hardening headers with the API values", () => {
    const headers = buildSecurityHeaders({ nonce: NONCE });

    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains; preload");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
  });

  it("enforces the CSP and never uses the Report-Only header", () => {
    const headers = buildSecurityHeaders({ nonce: NONCE });

    expect(headers["Content-Security-Policy"]).toBeTypeOf("string");
    expect(Object.keys(headers)).not.toContain("Content-Security-Policy-Report-Only");
  });

  it("allows scripts only from self and the nonce, without unsafe-inline or unsafe-eval", () => {
    const csp = directives(buildSecurityHeaders({ nonce: NONCE })["Content-Security-Policy"]);

    expect(csp.get("script-src")).toEqual(["'self'", `'nonce-${NONCE}'`]);
  });

  it("closes object, base, form, and frame-ancestors sources", () => {
    const csp = directives(buildSecurityHeaders({ nonce: NONCE })["Content-Security-Policy"]);

    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("base-uri")).toEqual(["'none'"]);
    expect(csp.get("form-action")).toEqual(["'self'"]);
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
    expect(csp.get("default-src")).toEqual(["'self'"]);
  });

  it("allows inline style attributes only in style-src", () => {
    const csp = directives(buildSecurityHeaders({ nonce: NONCE })["Content-Security-Policy"]);

    expect(csp.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it("adds the API origin to connect-src only when one is given", () => {
    const without = directives(buildSecurityHeaders({ nonce: NONCE })["Content-Security-Policy"]);
    const withApi = directives(buildSecurityHeaders({ nonce: NONCE, apiOrigin: "https://api.example.test" })["Content-Security-Policy"]);

    expect(without.get("connect-src")).toEqual(["'self'"]);
    expect(withApi.get("connect-src")).toEqual(["'self'", "https://api.example.test"]);
  });
});

describe("generateNonce", () => {
  it("returns a different base64 value of at least 128 bits on every call", () => {
    const first = generateNonce();
    const second = generateNonce();

    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    expect(atob(first).length).toBeGreaterThanOrEqual(16);
  });
});

describe("resolveApiOrigin", () => {
  it("returns the origin of an absolute API URL", () => {
    expect(resolveApiOrigin("https://api.example.test/base/path")).toBe("https://api.example.test");
  });

  it("returns undefined for a relative, empty, or invalid value", () => {
    expect(resolveApiOrigin("/api/app")).toBeUndefined();
    expect(resolveApiOrigin("")).toBeUndefined();
    expect(resolveApiOrigin(undefined)).toBeUndefined();
    expect(resolveApiOrigin("not a url")).toBeUndefined();
  });
});

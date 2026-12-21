import { describe, expect, it, vi } from "vitest";
import { NONCE_HEADER, withSecurityHeaders } from "@/lib/security-headers";

const HTML = { "Content-Type": "text/html; charset=utf-8" };

function cspNonce(response: Response): string {
  const csp = response.headers.get("Content-Security-Policy") ?? "";
  const match = /'nonce-([^']+)'/.exec(csp);
  if (!match) throw new Error(`no nonce in: ${csp}`);
  return match[1];
}

describe("withSecurityHeaders", () => {
  it("adds the security headers to an HTML response", async () => {
    const handle = withSecurityHeaders(async () => new Response("<html></html>", { headers: HTML }));

    const response = await handle(new Request("http://localhost/"));

    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Security-Policy")).toContain("script-src 'self' 'nonce-");
    expect(response.headers.get("Content-Security-Policy-Report-Only")).toBeNull();
    expect(await response.text()).toBe("<html></html>");
  });

  it("adds the same headers to a 404 response", async () => {
    const handle = withSecurityHeaders(async () => new Response("missing", { status: 404, headers: HTML }));

    const response = await handle(new Request("http://localhost/nope"));

    expect(response.status).toBe(404);
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Content-Security-Policy")).toBeTruthy();
  });

  it("adds the headers to a redirect whose headers are immutable", async () => {
    const handle = withSecurityHeaders(async () => Response.redirect("http://localhost/login", 302));

    const response = await handle(new Request("http://localhost/"));

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("http://localhost/login");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
  });

  it("answers 500 with the headers when the handler throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const handle = withSecurityHeaders(async () => {
      throw new Error("boom");
    });

    const response = await handle(new Request("http://localhost/"));

    expect(response.status).toBe(500);
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(await response.text()).not.toContain("boom");
  });

  it("gives every request its own nonce and passes it to the handler in the request header", async () => {
    const seen: string[] = [];
    const handle = withSecurityHeaders(async (request) => {
      seen.push(request.headers.get(NONCE_HEADER) ?? "");
      return new Response("ok", { headers: HTML });
    });

    const first = await handle(new Request("http://localhost/"));
    const second = await handle(new Request("http://localhost/"));

    expect(cspNonce(first)).not.toBe(cspNonce(second));
    expect(seen).toEqual([cspNonce(first), cspNonce(second)]);
  });

  it("overwrites a nonce header that the client sends", async () => {
    let seen = "";
    const handle = withSecurityHeaders(async (request) => {
      seen = request.headers.get(NONCE_HEADER) ?? "";
      return new Response("ok", { headers: HTML });
    });

    const response = await handle(new Request("http://localhost/", { headers: { [NONCE_HEADER]: "attacker-value" } }));

    expect(seen).not.toBe("attacker-value");
    expect(seen).toBe(cspNonce(response));
  });

  it("sets no-store on an HTML response that has no cache policy, and keeps an existing one", async () => {
    const bare = await withSecurityHeaders(async () => new Response("a", { headers: HTML }))(new Request("http://localhost/"));
    const cached = await withSecurityHeaders(
      async () => new Response("b", { headers: { ...HTML, "Cache-Control": "private, max-age=0" } }),
    )(new Request("http://localhost/"));

    expect(bare.headers.get("Cache-Control")).toBe("no-store");
    expect(cached.headers.get("Cache-Control")).toBe("private, max-age=0");
  });

  it("puts the ERP origin into form-action and the API origin into connect-src", async () => {
    const handle = withSecurityHeaders(async () => new Response("<html></html>", { headers: HTML }), {
      apiOrigin: "https://api.example.test",
      erpOrigin: "https://erp.example.test",
    });

    const csp = (await handle(new Request("http://localhost/"))).headers.get("Content-Security-Policy") ?? "";

    expect(csp).toContain("form-action 'self' https://erp.example.test;");
    expect(csp).toContain("connect-src 'self' https://api.example.test;");
  });

  it("keeps the status, the other headers, and the body of the handler response", async () => {
    const handle = withSecurityHeaders(
      async () => new Response("body", { status: 201, headers: { ...HTML, "X-Custom": "kept" } }),
    );

    const response = await handle(new Request("http://localhost/"));

    expect(response.status).toBe(201);
    expect(response.headers.get("X-Custom")).toBe("kept");
    expect(await response.text()).toBe("body");
  });

  it("keeps a streamed body and every Set-Cookie header of the handler response", async () => {
    const handle = withSecurityHeaders(async () => {
      const body = new ReadableStream<string>({
        start(controller) {
          controller.enqueue("part one, ");
          controller.enqueue("part two");
          controller.close();
        },
      }).pipeThrough(new TextEncoderStream());
      const headers = new Headers(HTML);
      headers.append("Set-Cookie", "session=abc; Path=/; HttpOnly");
      headers.append("Set-Cookie", "theme=dark; Path=/");
      return new Response(body, { headers });
    });

    const response = await handle(new Request("http://localhost/"));

    expect(response.headers.getSetCookie()).toEqual(["session=abc; Path=/; HttpOnly", "theme=dark; Path=/"]);
    expect(await response.text()).toBe("part one, part two");
  });
});

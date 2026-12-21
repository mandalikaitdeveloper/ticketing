/**
 * Security headers of the web server (ADR 0027).
 *
 * The Nitro server sends HTML that holds inline scripts, so the CSP needs a nonce that changes on every
 * response. `src/server.ts` wraps the Start handler with `withSecurityHeaders`; `getRouter()` reads the same
 * nonce from the request header and gives it to the router, which stamps it on every inline script.
 */

/** Request header that carries the nonce from the wrapper to `getRouter()`. The wrapper always overwrites it. */
export const NONCE_HEADER = "x-csp-nonce";

const HSTS = "max-age=63072000; includeSubDomains; preload";

/** 16 random bytes (128 bits), base64. */
export function generateNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

/**
 * The origin of an absolute http(s) URL, or `undefined` when the value is empty or not such a URL. Used for the
 * API URL (same-origin when empty: `'self'` covers it) and for `ERP_ORIGIN`.
 */
export function resolveApiOrigin(apiUrl: string | undefined): string | undefined {
  if (!apiUrl) return undefined;
  try {
    const url = new URL(apiUrl);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

export type SecurityHeaderOptions = { nonce: string; apiOrigin?: string; erpOrigin?: string };

export function buildSecurityHeaders({ nonce, apiOrigin, erpOrigin }: SecurityHeaderOptions): Record<string, string> {
  const connectSrc = ["'self'", ...(apiOrigin ? [apiOrigin] : [])];
  // The logout posts a hidden form to the ERP end-session endpoint (goToEndSession, FS02). form-action
  // applies to that POST, so the ERP origin must be in it, or the browser blocks the logout.
  const formAction = ["'self'", ...(erpOrigin ? [erpOrigin] : [])];
  // style-src keeps 'unsafe-inline': Radix and floating elements write inline `style` attributes, which a nonce cannot cover.
  // script-src never has 'unsafe-inline' or 'unsafe-eval'.
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    `connect-src ${connectSrc.join(" ")}`,
    "object-src 'none'",
    "base-uri 'none'",
    `form-action ${formAction.join(" ")}`,
    "frame-ancestors 'none'",
  ].join("; ");

  return {
    "Content-Security-Policy": csp,
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": HSTS,
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
}

type Handle<Opts> = (request: Request, opts?: Opts) => Response | Promise<Response>;

/**
 * Wrap a Start fetch handler: give each request a fresh nonce, and set the security headers on every response
 * (also 404, redirect, and error). The response is rebuilt because a redirect response has immutable headers.
 */
export function withSecurityHeaders<Opts>(
  handle: Handle<Opts>,
  origins: { apiOrigin?: string; erpOrigin?: string } = {},
): (request: Request, opts?: Opts) => Promise<Response> {
  return async (request, opts) => {
    const nonce = generateNonce();
    // Set the nonce on the incoming request itself. The Nitro dev server passes a request object that
    // `new Request(request, ...)` cannot copy, and an overwrite also removes any value the client sent.
    request.headers.set(NONCE_HEADER, nonce);

    let response: Response;
    try {
      response = await handle(request, opts);
    } catch (error) {
      console.error("web request failed", error);
      response = new Response("Internal Server Error", { status: 500 });
    }

    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(buildSecurityHeaders({ nonce, ...origins }))) headers.set(name, value);
    // A shared cache must never reuse an HTML page with another request's nonce.
    if (headers.get("Content-Type")?.includes("text/html") && !headers.has("Cache-Control")) headers.set("Cache-Control", "no-store");

    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };
}

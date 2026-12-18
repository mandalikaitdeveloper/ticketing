import { isHttpUrl } from "@/lib/safe-url";
import { backendOrigin } from "@/lib/ssr";

// Browser navigation to the API (not an apiFetch call): the API answers with a redirect to ERP.
const SSO_LOGIN_PATH = "/api/auth/sso/login";
const SSO_ERROR_PATH = "/auth/sso-error?reason=provider_error";
const SIGNED_OUT_PATH = "/auth/signed-out";
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

// Loop breaker: the SSO login runs without a user click when the session is missing. If the
// refresh cookie never sticks, the page would bounce between Ticketing and ERP forever. Only time
// stamps are stored: no token, no session data, no path (FS02).
const ATTEMPTS_KEY = "ticketing.sso.attempts";
const ATTEMPT_WINDOW_MS = 30_000;
const MAX_ATTEMPTS = 2;

/**
 * FS04: `return_to` is a same-origin relative path. Reject a full URL, a protocol-relative
 * `//host`, a backslash form (browsers read `/\host` as `//host`), control characters (browsers
 * remove tab and line breaks, so `/\t/host` reads as `//host`), and the auth result pages
 * (a login that returns there would only show the message again).
 */
function isSafeReturnTo(path: string): boolean {
  return (
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.includes("\\") &&
    !CONTROL_CHARACTERS.test(path) &&
    !path.startsWith("/auth/")
  );
}

/** SSO login URL. An unsafe `returnTo` is dropped; the API then returns the user to `/`. */
export function ssoLoginUrl(returnTo?: string | null): string {
  const base = `${backendOrigin()}${SSO_LOGIN_PATH}`;
  return returnTo && isSafeReturnTo(returnTo) ? `${base}?return_to=${encodeURIComponent(returnTo)}` : base;
}

/** Leave the SPA for the SSO login. A full page navigation, because the endpoint is on the API. */
export function startSsoLogin(returnTo?: string | null): void {
  window.location.assign(ssoLoginUrl(returnTo));
}

/** Path and query of the page the user is on, for `return_to`. */
export function currentReturnTo(): string {
  return `${window.location.pathname}${window.location.search}`;
}

/** The attempts in the last 30 s, or `null` when the storage cannot be read. */
function readAttempts(now: number): number[] | null {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(ATTEMPTS_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((time): time is number => typeof time === "number" && now - time < ATTEMPT_WINDOW_MS)
      : [];
  } catch {
    return null; // storage blocked (private mode) or corrupt: the breaker cannot work
  }
}

/** `false` when the storage cannot be written. */
function writeAttempts(attempts: number[]): boolean {
  try {
    if (attempts.length) window.sessionStorage.setItem(ATTEMPTS_KEY, JSON.stringify(attempts));
    else window.sessionStorage.removeItem(ATTEMPTS_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Forget the attempts. Call it when a session started, so a later expiry begins a fresh count. */
export function clearSsoAttempts(): void {
  writeAttempts([]);
}

let leaving = false;
let endingSession = false;

/**
 * Call it when the user starts the logout. Until the browser follows the end-session URL, a 401 of another
 * request (a poll in flight) must not start the SSO login: that navigation races the end-session POST and
 * can end at the ERP login instead of the signed-out page (F8).
 */
export function beginEndSession(): void {
  endingSession = true;
}

/** The logout failed and the user stays signed in: allow the SSO login again. */
export function cancelEndSession(): void {
  endingSession = false;
}

/**
 * SSO login without a user click (no session, or the session expired). After 2 attempts in 30 s
 * it shows the SSO error page instead and resets the count. When the counter cannot be read or
 * written, the loop cannot be stopped, so it shows the SSO error page too: its retry button
 * starts the login by hand (FS04). One page navigates once: parallel 401 responses call this
 * several times and count as one attempt.
 */
export function autoSsoLogin(returnTo?: string | null): void {
  if (leaving || endingSession) return;
  leaving = true;
  const now = Date.now();
  const attempts = readAttempts(now);
  if (attempts === null) {
    window.location.assign(SSO_ERROR_PATH);
    return;
  }
  if (attempts.length >= MAX_ATTEMPTS) {
    writeAttempts([]);
    window.location.assign(SSO_ERROR_PATH);
    return;
  }
  if (!writeAttempts([...attempts, now])) {
    window.location.assign(SSO_ERROR_PATH);
    return;
  }
  startSsoLogin(returnTo);
}

/**
 * Leave the SPA for the SSO login from inside a route load. The returned promise never
 * settles, so the load stops while the browser navigates and the shell never renders.
 */
export function redirectToSsoLogin(returnTo?: string | null): Promise<never> {
  autoSsoLogin(returnTo);
  return new Promise<never>(() => {});
}

/**
 * Follow the `end_session_url` of the logout response with a hidden POST form, so that the
 * `id_token_hint` never sits in a URL (browser history, proxy logs; FS02). The ERP end-session
 * endpoint accepts POST. Only an http(s) URL is used. Any other value shows the signed-out
 * page: the Ticketing session has already ended.
 */
export function goToEndSession(endSessionUrl: string): void {
  if (!isHttpUrl(endSessionUrl)) {
    window.location.assign(SIGNED_OUT_PATH);
    return;
  }
  const url = new URL(endSessionUrl);
  const form = document.createElement("form");
  form.method = "post";
  form.action = `${url.origin}${url.pathname}`;
  form.style.display = "none";
  for (const [name, value] of url.searchParams) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

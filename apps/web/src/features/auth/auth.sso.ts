import { isHttpUrl } from "@/lib/safe-url";
import { backendOrigin } from "@/lib/ssr";
import { jotaiStore } from "@/lib/store";
import { endingSessionAtom } from "./auth.store";

// Browser navigation to the API (not an apiFetch call): the API answers with a redirect to ERP.
const SSO_LOGIN_PATH = "/api/auth/sso/login";
/** Web-only reason: the loop breaker stopped the automatic login. The API never sends it. */
export const AUTO_LOGIN_STOPPED_REASON = "auto_login_stopped";
const SSO_ERROR_PATH = `/auth/sso-error?reason=${AUTO_LOGIN_STOPPED_REASON}`;
const SIGNED_OUT_PATH = "/auth/signed-out";
/** Web-only reason: the API never sends it. ERP was not reached, so its session can still be active. */
export const LOGOUT_INCOMPLETE_REASON = "logout_incomplete";
const LOGOUT_INCOMPLETE_PATH = `/auth/sso-error?reason=${LOGOUT_INCOMPLETE_REASON}`;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

// Loop breaker: the SSO login runs without a user click when the session is missing. If the
// refresh cookie never sticks, the page would bounce between Ticketing and ERP forever. Only time
// stamps are stored: no token, no session data, no path (FS02).
/** Time the browser gets to start leaving the page after the end-session POST before the logout counts as failed. */
const END_SESSION_TIMEOUT_MS = 10_000;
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

/** Keep the spinner and the 401 guard active until the browser leaves. */
export function beginEndSession(): void {
  jotaiStore.set(endingSessionAtom, true);
}

export function cancelEndSession(): void {
  jotaiStore.set(endingSessionAtom, false);
}

/**
 * `pageshow` listener. The back-forward cache restores a page with its memory: the logout spinner
 * and the `leaving` flag stay on, and no guard runs again. A reload runs the session bootstrap.
 */
export function reloadIfRestoredWhileLeaving(event: PageTransitionEvent): void {
  if (event.persisted && (leaving || jotaiStore.get(endingSessionAtom))) window.location.reload();
}

/**
 * SSO login without a user click (no session, or the session expired). After 2 attempts in 30 s
 * it shows the SSO error page instead and resets the count. When the counter cannot be read or
 * written, the loop cannot be stopped, so it shows the SSO error page too: its retry button
 * starts the login by hand (FS04). One page navigates once: parallel 401 responses call this
 * several times and count as one attempt.
 */
export function autoSsoLogin(returnTo?: string | null): void {
  // A concurrent 401 must not start login before ERP finishes ending the session.
  if (leaving || jotaiStore.get(endingSessionAtom)) return;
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
  window.location.assign(ssoLoginUrl(returnTo));
}

/**
 * The SSO login of `/auth/signed-out`, the one planned step after the ERP logout. It is not a loop, so it
 * does not count an attempt: counting it tripped the breaker when the user opened Ticketing again within
 * 30 s. A real loop still trips, because the callback returns to an app page whose guard counts.
 */
export function startSsoLoginAfterSignOut(): void {
  if (leaving) return;
  leaving = true;
  window.location.replace(ssoLoginUrl());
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
 * endpoint accepts POST. If the API returns the local callback as a fallback, ERP has
 * not ended its session. Starting SSO automatically could sign the user straight back in, so
 * the browser shows the incomplete-logout page, which has no login action. The same page shows when the
 * POST cannot leave: a CSP form-action block, or no navigation start after END_SESSION_TIMEOUT_MS (Ragel #4).
 */
export function goToEndSession(endSessionUrl: string): void {
  if (!isHttpUrl(endSessionUrl)) {
    window.location.replace(LOGOUT_INCOMPLETE_PATH);
    return;
  }
  const url = new URL(endSessionUrl);
  // Compare the path only: the configured callback origin can differ from the page origin.
  if (url.pathname.replace(/\/+$/, "") === SIGNED_OUT_PATH) {
    window.location.replace(LOGOUT_INCOMPLETE_PATH);
    return;
  }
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
  watchEndSessionSubmit();
  form.submit();
}

/**
 * Leave the logout spinner for the incomplete-logout page when the end-session POST is blocked or never starts.
 * `beforeunload` marks the start of the navigation: from then on a slow ERP answer must not be cut off, so only
 * the timer stops. A CSP violation still counts.
 */
function watchEndSessionSubmit(): void {
  const onViolation = (event: Pick<SecurityPolicyViolationEvent, "effectiveDirective">) => {
    if (event.effectiveDirective === "form-action") fail();
  };
  const stopTimer = () => clearTimeout(timer);
  const timer = setTimeout(fail, END_SESSION_TIMEOUT_MS);
  function fail() {
    stopTimer();
    window.removeEventListener("beforeunload", stopTimer);
    document.removeEventListener("securitypolicyviolation", onViolation);
    window.location.replace(LOGOUT_INCOMPLETE_PATH);
  }
  window.addEventListener("beforeunload", stopTimer);
  document.addEventListener("securitypolicyviolation", onViolation);
}

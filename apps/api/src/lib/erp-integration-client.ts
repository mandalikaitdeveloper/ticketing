import { env } from "../config/env.js";
import { AppError, ServiceUnavailableError } from "./errors.js";
import { logger } from "./logger.js";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
// Printable ASCII without spaces: a key with control characters or whitespace is never sent (header injection).
const API_KEY_PATTERN = /^[!-~]+$/;

type FailureKind = "unavailable" | "bad_response";

/** An internal failure of one ERP read. It never leaves the read: `toAppError` maps it. A caller's map function throws it for a body it refuses. */
export class ErpFailure extends Error {
  constructor(
    readonly kind: FailureKind,
    readonly reason: string,
    readonly upstreamStatus?: number,
  ) {
    super(reason);
  }
}

type ErpConfig = { origin: string; apiKey: string };

/** The error code and the Indonesian message of one failure class, chosen by the caller. */
export type ErpErrorText = { code: string; message: string };

export type ErpReadOptions<T> = {
  /** Fixed path, built by the caller. A variable segment is encoded with `encodeURIComponent`. */
  path: string;
  /** Query string pairs, named key by key by the caller. Absent filters are not listed. */
  params?: ReadonlyArray<readonly [string, string]>;
  /** Body cap in bytes, read by the caller at call time. */
  bodyLimit: number;
  /** The time budget object of the caller. `timeoutMs` is read at call time, so a test can shorten it. */
  limits: { timeoutMs: number };
  /** A 404 returns the `not_found` outcome instead of a bad response. */
  allowNotFound?: boolean;
  unavailable: ErpErrorText;
  badResponse: ErpErrorText;
  /** The log message of a failed read. It carries no URL, key, or body. */
  logMessage: string;
  /** Maps the parsed body. It throws `ErpFailure` for a body it refuses. */
  map: (body: unknown) => T;
};

export type ErpReadResult<T> = { outcome: "ok"; value: T } | { outcome: "not_found" };

function resolveConfig(): ErpConfig {
  const rawBase = env.ERP_INTEGRATION_BASE_URL.trim();
  const apiKey = env.ERP_INTEGRATION_API_KEY;
  if (rawBase === "" || apiKey.trim() === "") throw new ErpFailure("unavailable", "config_missing");
  if (!API_KEY_PATTERN.test(apiKey)) throw new ErpFailure("unavailable", "config_key_invalid");

  let base: URL;
  try {
    base = new URL(rawBase);
  } catch {
    throw new ErpFailure("unavailable", "config_url_invalid");
  }
  const isHttps = base.protocol === "https:";
  const isLoopbackHttp = base.protocol === "http:" && LOOPBACK_HOSTS.has(base.hostname) && !env.isProduction;
  if (!isHttps && !isLoopbackHttp) throw new ErpFailure("unavailable", "config_scheme_invalid");

  const originOnly =
    base.username === "" && base.password === "" && base.pathname === "/" && base.search === "" && base.hash === "" &&
    !rawBase.includes("?") && !rawBase.includes("#");
  if (!originOnly) throw new ErpFailure("unavailable", "config_not_origin");

  return { origin: base.origin, apiKey };
}

function buildUrl(config: ErpConfig, path: string, params: ReadonlyArray<readonly [string, string]>): string {
  const url = new URL(path, config.origin);
  for (const [key, value] of params) url.searchParams.set(key, value);
  return url.toString();
}

function discardBody(response: Response): void {
  void response.body?.cancel().catch(() => undefined);
}

// Reads the body in chunks and stops at the cap, so an endless or oversized stream never fills memory (S23).
async function readBoundedText(response: Response, limit: number): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > limit) {
    discardBody(response);
    throw new ErpFailure("bad_response", "body_too_large");
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => undefined);
        throw new ErpFailure("bad_response", "body_too_large");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof ErpFailure) throw error;
    throw new ErpFailure("unavailable", "body_read_failed");
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

function parseJson(text: string, reason: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ErpFailure("bad_response", reason);
  }
}

type RawRead = { outcome: "ok"; body: unknown } | { outcome: "not_found" };

// Fetches one ERP body. Redirects are never followed: the manual mode returns the 3xx so it can be refused.
async function request(config: ErpConfig, url: string, options: ErpReadOptions<unknown>, signal: AbortSignal): Promise<RawRead> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${config.apiKey}`, Accept: "application/json" },
      redirect: "manual",
      signal,
    });
  } catch {
    throw new ErpFailure("unavailable", signal.aborted ? "timeout" : "network_error");
  }

  const { status } = response;
  if (status === 429 || status >= 500) {
    discardBody(response);
    throw new ErpFailure("unavailable", "upstream_unavailable", status);
  }
  if (status === 404 && options.allowNotFound) {
    discardBody(response);
    return { outcome: "not_found" };
  }
  // DRP validates the input before the call, so an ERP 422 is an upstream fault, never the caller's error.
  if (status !== 200) {
    discardBody(response);
    throw new ErpFailure("bad_response", status >= 300 && status < 400 ? "redirect_refused" : "status_unexpected", status);
  }
  return { outcome: "ok", body: parseJson(await readBoundedText(response, options.bodyLimit), "body_not_json") };
}

// One budget covers the connection, the headers, and the body read. The race guarantees the deadline
// even when a stalled stream ignores the abort signal.
async function withinBudget<T>(timeoutMs: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ErpFailure("unavailable", "timeout"));
    }, timeoutMs);
  });
  const work = run(controller.signal);
  work.catch(() => undefined);
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

// Logs the category and the ERP status only. No URL, key, header, or upstream body reaches a log or a client.
function toAppError(error: unknown, options: ErpReadOptions<unknown>): AppError {
  const { unavailable, badResponse, logMessage } = options;
  if (!(error instanceof ErpFailure)) {
    logger.warn(logMessage, { reason: "unexpected_error" });
    return new AppError(badResponse.message, 502, badResponse.code);
  }
  logger.warn(logMessage, { reason: error.reason, upstream_status: error.upstreamStatus });
  if (error.kind === "unavailable") return new ServiceUnavailableError(unavailable.message, unavailable.code);
  return new AppError(badResponse.message, 502, badResponse.code);
}

/**
 * Reads one JSON body from the ERP integration API on demand. It checks the config at call time, sends one GET
 * with the bearer key, refuses redirects, caps the body, and keeps one time budget. A failure becomes the
 * caller's 502 or 503 error. Nothing is retried or stored.
 */
export function readErp<T>(options: ErpReadOptions<T> & { allowNotFound: true }): Promise<ErpReadResult<T>>;
export function readErp<T>(options: ErpReadOptions<T> & { allowNotFound?: false }): Promise<T>;
export async function readErp<T>(options: ErpReadOptions<T>): Promise<T | ErpReadResult<T>> {
  try {
    const config = resolveConfig();
    const url = buildUrl(config, options.path, options.params ?? []);
    const raw = await withinBudget(options.limits.timeoutMs, (signal) => request(config, url, options, signal));
    // `request` returns not_found only when the caller allowed it.
    if (raw.outcome === "not_found") return raw;
    const value = options.map(raw.body);
    return options.allowNotFound ? { outcome: "ok", value } : value;
  } catch (error) {
    throw toAppError(error, options);
  }
}

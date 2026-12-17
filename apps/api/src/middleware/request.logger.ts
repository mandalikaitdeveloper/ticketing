import type { MiddlewareHandler } from 'hono';
import { logger } from '../lib/logger.js';

const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);
// A refused body is re-read only when it is small; a 413 or a large body (512 KB stock documents) is never re-read.
const RAW_BODY_LOG_MAX_BYTES = 64 * 1024;

const mayReadRawBody = (status: number, contentLength: string | undefined): boolean => {
  if (status === 413) return false;
  const bytes = Number(contentLength);
  return Number.isFinite(bytes) && bytes <= RAW_BODY_LOG_MAX_BYTES;
};

// The SSO callback query holds one-time codes and the login state (BR10). Their values never reach a log line, on any path.
// This list applies to the logged `query` only. The body and error logs keep their own rules (S03).
const REDACTED_QUERY_KEYS = new Set(['code', 'state', 'session_state']);

// The match ignores case: `CODE` and `State` are redacted like `code` and `state`.
const isRedactedQueryKey = (key: string): boolean => REDACTED_QUERY_KEYS.has(key.toLowerCase());

const redactQuery = (query: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(query).map(([key, value]) => [key, isRedactedQueryKey(key) ? '[REDACTED]' : value]));

const decodeQueryKey = (rawKey: string): string => {
  try {
    return decodeURIComponent(rawKey.replace(/\+/g, ' '));
  } catch {
    return rawKey;
  }
};

/**
 * Redacts the query values in one text log line (BR10). Hono's `logger` writes `<-- GET <path>?<query>` and
 * `--> GET <path>?<query> <status> <time>`, so the line holds the raw query. The query ends at the first space.
 * The key is decoded before the match, so `%63ode` is `code`.
 */
export const redactQueryInLine = (line: string): string => {
  const start = line.indexOf('?');
  if (start < 0) return line;
  const end = line.indexOf(' ', start);
  const queryEnd = end < 0 ? line.length : end;
  const redacted = line
    .slice(start + 1, queryEnd)
    .split('&')
    .map((pair) => {
      const equals = pair.indexOf('=');
      if (equals < 0) return pair;
      return isRedactedQueryKey(decodeQueryKey(pair.slice(0, equals))) ? `${pair.slice(0, equals)}=[REDACTED]` : pair;
    })
    .join('&');
  return `${line.slice(0, start + 1)}${redacted}${line.slice(queryEnd)}`;
};

export const requestLogger: MiddlewareHandler = async (c, next) => {
  const start = Date.now();
  await next();
  const status = c.res.status;
  const duration = Date.now() - start;
  const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'http';

  // Prefer the already-validated/parsed data (set by `validate()` downstream) over
  // re-reading the raw request — cheaper and never touches multipart/file bodies.
  const query = c.req.valid('query' as never) ?? c.req.query();
  let body: unknown;
  if (BODY_METHODS.has(c.req.method)) {
    body = c.req.valid('json' as never);
    if (
      body === undefined &&
      (c.req.header('content-type') ?? '').includes('application/json') &&
      mayReadRawBody(status, c.req.header('content-length'))
    ) {
      body = await c.req.json().catch(() => undefined);
    }
  }

  logger[level](`${c.req.method} ${c.req.path} ${status} ${duration}ms`, {
    requestId: c.get('requestId'),
    method: c.req.method,
    path: c.req.path,
    status,
    durationMs: duration,
    ...(Object.keys(query).length ? { query: redactQuery(query) } : {}),
    ...(body !== undefined ? { body } : {}),
  });
};

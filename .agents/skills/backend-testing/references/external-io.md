# External IO — the Only Place for Fakes

Object storage, Google Sheets, outbound HTTP, and BullMQ enqueues are
not the code under test, so tests replace them. Postgres and Redis are part of the system and are
never faked (T04, A07).

## Use `spyOn`, scoped to one file

Examples for storage and Google Sheets are templates: Ticketing has no such client yet. The patterns hold
for the first one.

```ts
// Example only: Ticketing has no src/lib/s3.ts yet.
import { afterEach, spyOn } from "bun:test";
import * as s3Lib from "../../lib/s3.js";

const putSpy = spyOn(s3Lib, "putObject").mockResolvedValue(undefined);
afterEach(() => putSpy.mockClear());
```

```ts
// Example only: Ticketing has no src/lib/google-sheets.ts yet.
import { GoogleSheetsClient } from "../../lib/google-sheets.js";

const readSpy = spyOn(GoogleSheetsClient.prototype, "readRange").mockResolvedValue([["SKU", "CODE", "NAME"]]);
const writeSpy = spyOn(GoogleSheetsClient.prototype, "writeRange").mockResolvedValue(undefined);
// assert ranges and payloads: expect(writeSpy).toHaveBeenCalledWith("A1:H1", [EXPECTED_HEADERS]);
```

```ts
// Example only: Ticketing has no import queue yet. Real spies: src/test/auth/cleanup/cleanup.worker.test.ts.
import { demandForecastImportQueue } from "../../../modules/application/demand-forecast/import/queue/demand-forecast-import.queue.js";

const addSpy = spyOn(demandForecastImportQueue, "add").mockResolvedValue({} as never);   // reason: Job type not needed here
```

Why `spyOn` and not `mock.module`: `mock.module` replaces the module for the whole `bun test`
process, not only the current file. A later file that expects the real implementation then breaks
silently. `src/test/auth/cleanup/cleanup.worker.test.ts` shows the pattern with `spyOn(cleanupService, "cleanupSessions")`.
Never `mock.module` on `config/prisma.js`.

## Keep external IO in a small `src/lib/` module

- One module or one client class per external system, for example `src/lib/<system>.ts` (no Ticketing
  client yet).
- Services call these functions; tests spy on them. No interface plus fake class (A07).
- A kill switch in `env.ts` turns a mirror off (for example `<X>_SYNC_ENABLED=false` in `.env.test`).

## Rules for real clients

- Timeout on every call (C04): `fetch(url, { signal: AbortSignal.timeout(10_000) })`, the SDK's
  timeout option for `googleapis`.
- Never call them inside a `$transaction` callback (D03). Do the IO before the transaction or after
  the commit; for S3, upload first, write the row in the transaction, and delete the object when
  the transaction fails.
- Map provider failures to `StorageError` (502) or `ServiceUnavailableError` (503); never leak the
  provider's message (E04).
- Credentials come from `env.ts` only (S04); tests never hold real credentials.

## What a fake must prove

| External | Assert |
|---|---|
| S3 `putObject` | Called once with a `generateKey` key that does not contain the user's file name (S19) |
| S3 `presignUrl` | Called with a `contentDisposition` for downloads |
| Google Sheets | Header check first; exact ranges; chunk boundaries of 5,000 rows; `clearRange` for stale rows |
| Queue `add` | Called with the deterministic `jobId` and the payload shape; not called on a validation error |
| Outbound `fetch` | A timeout path maps to a clean error; no retry storm |

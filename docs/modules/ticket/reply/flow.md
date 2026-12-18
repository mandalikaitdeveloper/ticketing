# Ticket reply and attachment — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Screens: [ui.md](ui.md). S2 flows: [../flow.md](../flow.md). Decision records: `docs/architecture/0013-ticket-change-contract.md` and `docs/architecture/0014-attachment-storage-and-delivery.md`.

S3 adds two validator rows, one write shape for a post and one for a delete, one link flow, and one cleanup job. It keeps the access chain, the order of checks, the transaction shape, and the idempotency pattern of S2.

## Status lifecycle (delta)

A reply and a delete never change the status (BR5). Both are self-loops on a status. The validator gains two rows (below).

```mermaid
stateDiagram-v2
    new --> new: reply (requester of the ticket)
    new --> new: remove a reply or file
    in_progress --> in_progress: remove a reply or file
    waiting_requester --> waiting_requester: remove a reply or file
```

In `resolved`, `closed`, `rejected`, and `cancelled`, a reply and a remove get 409 `INVALID_STATUS_TRANSITION` (BR4, BR25). The S2 edges (create, edit, cancel) stay. Nothing in S3 enters `in_progress` or `waiting_requester`. The `remove` rows name them for the fixtures of AC49 and for S5 and S6.

| Action | Code | From | To | Who | Guard | Side effects | Status |
|---|---|---|---|---|---|---|---|
| reply | none | `new` | `new` | the requester of the ticket | the version matches; body 1 to 2000 characters; at most 3 valid files | one `replied` change and version +1; activity log `CREATE` | planned |
| remove | none | `new`, `in_progress`, `waiting_requester` | the same status | the requester of the ticket, for own items | the version matches; the item belongs to the ticket and to the person | one `reply_deleted` or `attachment_deleted` change and version +1, unless the item is already deleted; activity log `DELETE` | planned |

## Validator (delta)

| Item | Decision |
|---|---|
| Rows added | `reply` (start `new`, ends `new`) and `remove` (start `new`, `in_progress`, or `waiting_requester`, ends in the same status). Each comes with its endpoint and its tests (ADR 0013 decision 1) |
| One `remove` row | A reply and a file follow one status rule (BR25), so one row serves both routes. The function `transition("remove", from)` returns `from` or throws 409 `INVALID_STATUS_TRANSITION` |
| `allowed_actions` | The enum of the detail answer gains `reply` and `remove`. `new` gives `["edit", "cancel", "reply", "remove"]`. `in_progress` and `waiting_requester` give `["remove"]`. The four final statuses give `[]`. It is a UX hint. The server checks again at each write |
| `removable` | Each reply and file in the thread answer carries `removable`. The service sets it from `allowed_actions`, the item state (not deleted), and the owner (the sender of the reply, or the requester for a create file). The web shows "Hapus" from it and copies no rule (FA01) |
| Actor and owner | As in S2: the route guard checks the key, and the service scopes by the requester. The owner check of an item is the same scope (BR27) |

S5 and S6 add their rows to the same table. S6 adds `reply` rows for `in_progress` and `waiting_requester` (T10, T13) and the IT actor kinds.

## Access (delta)

Every S3 route runs one per-action key guard (`authenticate`, the reply or read keys of [rbac api.md](../../rbac/api.md), `validate`, then the service). A missing key answers 403 before any row read (rbac BR5). History: the S2 Requester gate (`requirePerm(ticketing:role:requester)` plus `requireRole("requester")`) is replaced (rbac, 2026-12-17). Two things change.

| Step | Change |
|---|---|
| 4 (body limit) | `POST /api/app/tickets` and `POST /api/app/tickets/:number/replies` take 16 MiB (16,777,216 bytes): 3 files of 5 MiB (15,728,640 bytes) and 1 MiB for the text and the multipart framing. The link route takes 1 KiB. The delete routes take 32 KiB. The two upload routes mount Hono `bodyLimit` (`hono/body-limit`, already imported in `apps/api/src/middleware/rate.limit.ts`) before `validate` and before `parseBody`. A body over the limit gets 413 while it streams, with no full parse. The 5 MiB limit of one file and the count of 3 files are checked after the parse (S06, S22). Source: <https://hono.dev/docs/middleware/builtin/body-limit> |
| 7 (scope) | A route that names a reply or a file gives one 404 for every cause: the ticket is missing, the ticket is not the caller's, or the item is missing or not of that ticket. The code is that of the item (`REPLY_NOT_FOUND`, `ATTACHMENT_NOT_FOUND`). So the body never says which cause holds (BR2, BR18, BR27, AB1, AB2). A route that names only the ticket keeps `TICKET_NOT_FOUND` |

The order inside the service is fixed for every route: the person row (403), the scope (404), then the checks of the next section.

## Order of checks inside the service

| Order | Check | Code | Applies to |
|---|---|---|---|
| 0 | Body size: `bodyLimit` on the route, before `validate` and `parseBody`. The size of one file and the file count come with checks 1 and 7, after the parse | 413 `PAYLOAD_TOO_LARGE` | create, reply, deletes, link |
| 1 | Shape: the text parts parse with the strict shared schema, at most 3 files, `version` and `idempotency_key` present | 422 `VALIDATION_ERROR` | create, reply, deletes (the controller, before the service) |
| 2 | The ticket exists and belongs to the person; for an item route, the item belongs to the ticket and to the person (a reply: `sender_id` is the caller; a file: its uploader is the caller, see data.md → Data rules). Create has no ticket in the URL, so it skips this check | 404 | reply, deletes |
| 3 | Replay: the same person, the same key. A reply replay reads only inside the scoped ticket. It matches when the hash is the same and the stored `ticket_number` is the ticket of the URL. Another hash, or the key of a reply on another ticket, gives 409 `IDEMPOTENCY_CONFLICT`. Create keeps the S2 rule: its key is unique with the requester and its hash has no ticket number | 200 or 409 | create, reply |
| 4 | The version equals the stored version | 409 `STALE_VERSION` | reply, deletes |
| 5 | The validator allows the action from the stored status | 409 `INVALID_STATUS_TRANSITION` | reply, deletes |
| 6 | Create: the category exists and is active (S2) | 422 `VALIDATION_ERROR` | create |
| 7 | Each file: size, not empty, content kind | 413 or 422 | create, reply |
| 8 | The write, with the storage calls around it | 200, 201 | all |

Which 409 wins: `STALE_VERSION`, as in S2. A refused file is a field rule, so it comes after the two 409 checks (S2 order: ownership, version, validator, fields). A refused file is found before any object reaches the storage (step 7 runs before the first `putObject`). The reads before the lock are fast paths only. Inside the transaction, after the lock on the ticket row (scoped by the requester), the order is fixed and the same for every write: scope and item ownership (check 2), the replay lookup within that ticket (check 3), the version (check 4), the validator (check 5), then the write.

## Post (create with files, and reply)

One flow serves both. Create has no ticket row yet, so it has no lock and no version check. Reply has both.

```mermaid
sequenceDiagram
    actor U as Requester
    participant W as apps/web
    participant A as apps/api
    participant S as Object storage
    participant DB as PostgreSQL
    U->>W: text and up to 3 files (key K made at page open)
    W->>A: multipart POST (text parts, files, version, K)
    A->>A: gate, parse, shape check, hash of text and files
    A->>DB: reply only: read the ticket by (N, requester), 404 when missing
    A->>DB: read the reply by (person, K)
    alt found, same hash, same ticket
        A-->>W: 200 replayed true, the reply as it is now
    else found, other hash or other ticket
        A-->>W: 409 IDEMPOTENCY_CONFLICT
    else not found
        A->>DB: check version and validator on the ticket read above
        A->>A: check each file (size, not empty, kind)
        A->>S: put each file under a random key
        A->>DB: BEGIN, lock the ticket row
        A->>DB: re-check scope (ticket scoped by the requester)
        A->>DB: read the reply by (person, K) within that ticket
        A->>DB: check version, then validator
        A->>DB: insert reply and file rows, ticket version + 1, change replied
        A->>DB: COMMIT
        A->>A: logActivity CREATE
        A-->>W: 201 replayed false
    end
```

Steps and decisions:

1. The controller parses the multipart body with `parseBody({ all: true })`. It checks the text parts with the strict shared schema and takes the part `files` as a list of `File` objects (a single file is wrapped). `validate(...)` has no multipart target, so this is the accepted pattern of the `file-upload` skill (H02, review only).
2. The hash is the SHA-256 of the text fields after trim and the list of files in order. For a reply it also holds the ticket number of the URL. Each file gives its cleaned name, its size, and the SHA-256 of its bytes. The key is not in the hash. The helper moves from the ticket module to `src/lib/idempotency.ts` at this second use (ADR 0013 Consequences, A08). S2 calls it from there.
3. For a reply, the scope check (404) runs before the replay read, and the replay matches only a stored reply of the same ticket. The same key and body sent on another ticket of the same person gives 409, and no reply on the second ticket (AC66, AB27). The replay check runs before the version check (BR10). A retry after a success carries the old version and must get 200, not 409.
4. Step 7 of the order reads the bytes in memory. Hono `parseBody` reads the whole request through the Web `Request.formData()` and buffers it (<https://hono.dev/docs/api/request#parsebody>). `bodyLimit` stops the read at 16 MiB and answers 413 (<https://hono.dev/docs/middleware/builtin/body-limit>). So a request buffers at most 16 MiB of body plus parser overhead `[Likely]`: the plan measures it in a test. The 5 MiB per-file check and the 3-file check run on the buffered parts, before any storage put. A single file over 5 MiB inside the bound is refused with 413 after the parse. The per-file check does not happen while the body streams. The design does not assume that Bun streams parts to disk. Kind detection reads the signature (PDF, JPEG, PNG) or checks UTF-8 without a NUL byte (TXT, A10). The kind decides the stored type and the extension of the key. The declared type and the extension of the name are never used (BR13).
5. The objects go to the storage before the transaction, one after another or at most 3 at a time (C05). No storage call runs inside the transaction (D03). A storage failure deletes the objects already stored and answers 502 `STORAGE_ERROR`. No row exists (BR12). If that delete fails, step 8 applies: the cleanup job or the sweep removes the object later.
6. The transaction locks the ticket row (`SELECT ... FOR UPDATE` scoped by the requester, D14), then runs the checks again in the fixed order: scope, the replay lookup within that ticket, the version, and the validator. Then it writes. The reply takes `version = ticket.version + 1`. The ticket update raises the version and `updated_at`, so the ticket moves to the top of the list (BR11).
7. The replay rule (Idempotency → Replay rule) is the same on every path. A match found inside the transaction ends it with no write. A parallel request that reaches the insert raises P2002 on `(sender_id, idempotency_key)`. The service catches it outside the transaction and applies the same rule: read the stored reply, then answer 200 or 409 (E03). In both paths and both outcomes the losing request deletes the objects it uploaded, with the `storage_cleanup` fallback of step 8.
8. Any error after the first `putObject`, and every lost replay of steps 6 and 7, deletes the objects of this request. When an object delete fails, the service inserts one `storage_cleanup` row (reason `orphan_upload`) for its key, in its own short write, and logs the key and never a name or a text (BR21). The cleanup job removes the object later. The error is thrown again.
   A crash between `putObject` and the transaction leaves an object with no row and no inventory row. The daily sweep of the cleanup job finds it (Cleanup job).
9. The activity log line is written after the commit, on a first post only. It holds the ticket number and the count of files, never the text, a name, or a link (BR21).
10. The answer is the reply with its files, plus `replayed`.

Create with files follows the same sequence, with these differences. The replay read uses the ticket row of S2 (`(requester_id, idempotency_key)`). The create has no ticket in its URL, so it keeps the S2 rule: the hash holds no ticket number. The hash adds the file list (ADR 0013 decision 4). There is no lock and no version check. The category check of S2 runs first. The transaction inserts the ticket, the first change `created`, and the file rows (`reply_id` null, positions 1 to 3). A replay returns the ticket as it is now, with its files, as in S2.

## Idempotency (reuse)

| Item | Decision (S11, T08) |
|---|---|
| Record | A reply row holds `idempotency_key` and `request_hash` with the unique index `(sender_id, idempotency_key)`. A create keeps the record on the ticket row (S2). No second table |
| Scope | One person. Rina and Dani can use the same key (AC18) |
| Hash | The S2 hash for a create, plus the file list. The reply hash covers the text and the file list |
| Replay rule | One rule for every path: the pre-lock fast path, the in-lock lookup, and the P2002 catch path. See the table below |
| Race | The read before the lock is a fast path. The repeated read under the lock decides in the normal case. The unique index is the last guard (D13) |
| Web | One key for each page open and for each composer after a success. A retry after a cut line reuses it. A change of text or files makes a new key (FS10) |

### Replay rule

Same person and same key. Compare the stored request hash and the stored ticket.

| Stored reply | Answer | Objects uploaded by this request |
|---|---|---|
| Same hash and same ticket as the URL | 200 with `replayed: true` and the reply as it is now (a deleted reply shows its mark). No new row, no new activity line | In the in-lock and P2002 paths: deleted, with the `storage_cleanup` fallback. In the fast path: none exist yet |
| Another hash, or another ticket | 409 `IDEMPOTENCY_CONFLICT`, no row (AC16, AC66) | The same as above |
| None | The request goes on | – |

For a create, the stored row is the ticket of S2, and the hash has no ticket number.


## Delete a reply or a file

Both run one transaction with the ticket row locked, as the S2 edit and cancel do (D14). The object delete runs after the commit.

```mermaid
sequenceDiagram
    participant A as apps/api service
    participant DB as PostgreSQL
    participant S as Object storage
    A->>DB: BEGIN, lock the ticket row (scoped by the requester)
    alt no ticket, no item of this ticket, or the item is not the caller's
        A-->>A: 404 (code of the item)
    end
    A->>A: the order after the lock: scope and item ownership, then version, then validator
    A->>A: version equal? else 409 STALE_VERSION
    A->>A: transition(remove, status), else 409 INVALID_STATUS_TRANSITION
    alt item already deleted
        A-->>A: nothing to write, answer 200
    else live item
        A->>DB: mark the reply or the file (deleted_at, text and name to null), guarded by deleted_at IS NULL
        A->>DB: a reply: mark its live files too
        A->>DB: ticket version + 1, insert change (reply_deleted or attachment_deleted)
    end
    A->>DB: COMMIT
    A->>A: logActivity DELETE when a row was written
    A->>S: delete each object of the marked files
    A->>DB: for each failed object delete, insert a storage_cleanup row (deleted_item)
```

Steps and decisions:

1. The order of checks is the fixed order above. Ownership of the item is part of check 3: a reply of another sender on an own ticket gives the same 404 as a missing reply (S05, BR27). S6 adds IT replies, and a Requester must never delete one. An item that is already deleted gets 200 with no write only after the version and the validator pass (A12, AC50). The version stays and no change row is written.
2. The mark is one guarded `UPDATE ... WHERE id AND deleted_at IS NULL`, in the transaction. The text or the name becomes null in the same statement (BR26). A reply delete marks the live files of that reply in the same transaction (BR28). A file delete leaves the reply text (BR28).
3. The change row holds ids and a count, never a text or a name (BR26, BR21). The shapes are in History rows below.
4. The storage calls run after the commit, at most 3 at a time (C05, D03). The answer does not wait for a failed delete: the service inserts one `storage_cleanup` row for the key in its own short write, logs the failure with the key, and answers 200 (A14, AB21). A failed insert is logged with the key too.
5. After the commit the item gives 404 on a link request (BR29), whatever the state of the object.
6. A delete after a re-post touches only the item that its id names (AB22).

## Link (view or download)

```mermaid
sequenceDiagram
    actor U as Requester
    participant A as apps/api
    participant DB as PostgreSQL
    U->>A: POST the link of file F of ticket N
    A->>DB: BEGIN, lock the ticket row FOR SHARE (scoped by the requester)
    A->>DB: read the live file F of N
    alt no ticket or no live file
        A->>DB: ROLLBACK
        A-->>U: 404 ATTACHMENT_NOT_FOUND, no link, no row
    else found
        A->>DB: insert the link row (person, file, expiry)
        A->>DB: COMMIT
        A->>A: presign the GET (forced type, disposition, cache control, safe name)
        A-->>U: 201 url and expires_at, no-store
    end
```

Steps and decisions:

1. The access check comes first. A person without the right, a missing file, and a deleted file give the same 404 and no link and no row (BR18, BR29, AC56, AB24).
2. The check, the lock, and the link row run in one short transaction (D03, D14). The lock is `FOR SHARE` on the ticket row. A delete holds `FOR UPDATE` on the same row, so the two never run together. A delete that commits first makes the re-check find the file deleted: 404 and no row (AB19). A link transaction that commits first lets the delete wait, then the delete runs.
3. The link row is written before the link is made (BR30; AWS "Auditing presigned URLs"). If the insert fails, no link leaves. The row holds no URL. The presign runs after the commit.
4. The presign is local signing with no network call. The lifetime is `S3_PRESIGNED_TTL_SEC` (300 by default). The response type and the disposition come from the stored kind, never from a request value (BR19, AC58). The presign also sets `response-cache-control` to `private, no-store`, a GetObject response override like the two others (AWS, <https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html>). So the browser does not keep the object after the link expires `[Likely]`: the plan proves it with the test bucket.
5. A delete reads as deleted at once and issues no new link. It cannot revoke a URL issued before it. The object is erased after that commit, and then S3 answers 404 on the URL (AC59). The residual window is the time between the delete commit and the object erase. If the erase fails, the scheduler retries, and the URL stays usable until it expires (accepted risk, AB19).
6. The controller writes the activity log line (R002), which holds the ticket number and the file id and no URL. The answer carries `Cache-Control: no-store`. The link is a bearer token (ADR 0014).
7. The viewer loads the link as an image `src`. This is a cross-origin image load and needs no bucket CORS `[Likely]`. AWS documents CORS for requests from page scripts, and the page does not name image loads. The plan proves it against the test bucket (AC60). The web app sets no CSP today (FS08), so no `img-src` rule blocks the S3 origin.

## History rows (delta)

| `type` | `version` | `before` | `after` |
|---|---|---|---|
| `replied` | the new ticket version | null | `{ "reply_id", "attachments": <count of files> }` |
| `reply_deleted` | the new ticket version | null | `{ "reply_id", "attachments": <count of files deleted with it> }` |
| `attachment_deleted` | the new ticket version | null | `{ "attachment_id", "reply_id": <id or null for a file of the create request> }` |

- No row holds a text, a file name, or a link (BR11, BR26). The detail shows the actor and the time, and the Riwayat labels are "Balasan", "Balasan dihapus", and "Lampiran dihapus" (A9).
- The S2 `created` row keeps its shape, also for a create with files. The files show in the detail.
- The actor is the person of the session. The read shows the current name (S1 A6).
- Nobody updates or deletes a row (S17).

## Cleanup job

Two Job Schedulers share one queue and one worker file.

| Item | Decision |
|---|---|
| Purpose | Remove every object that must leave the storage and still exists: after a failed delete of an item (A14, `deleted_item`), after a lost or failed post (`orphan_upload`), and after a crash (the sweep). The retry by a scheduler (user choice D2) |
| Queue | `QUEUES.ticketAttachmentCleanup`, name `ticket-attachment-cleanup` (J07). The queue file and the worker file live in the ticket feature, and `src/worker.ts` registers the worker (J01) |
| Retry run | A Job Scheduler with a fixed scheduler id, every 15 minutes, `tz: "Asia/Jakarta"` (J09). The bootstrap follows `bootstrapSessionCleanup` in `apps/api/src/modules/auth/cleanup/cleanup.queue.ts` |
| Payload | None. The processor takes no input from the job (J04, J06) |
| Retry work | Read up to 100 `storage_cleanup` rows with `attempts` below 10, oldest first. Delete each object, at most 5 at a time (C05). On success delete the row. On a failure add 1 to `attempts` and set `last_error` to the error message (no link, no name). When a row reaches 10 attempts the run logs an error with the key and keeps the row. Ops reads it (J10) |
| Sweep run | A second Job Scheduler, once a day at 02:00 `Asia/Jakarta`, starts a cycle. A job pages through `ListObjectsV2` under the prefix `ticket-attachments/` with the continuation token, at most 10 pages of 1000 keys. It checks only keys older than 1 day. For each key with no `ticket_attachments.object_key` and no `storage_cleanup` row it inserts a `storage_cleanup` row (`orphan_upload`). The next retry run deletes the object. An object under 1 day old is never touched, so an upload in flight is safe. When the listing has more keys, the job saves the cursor and then enqueues its own next job at once, in the same queue, with a `jobId` derived from a hash of the cursor, so a double enqueue makes one job (J03). The enqueue uses BullMQ job retry: 5 attempts with exponential backoff (J05). The page size (1000) and the page count (10) are tuning values, not caps on the cycle The chain ends when the listing ends and the cursor is cleared. If an enqueue fails, the 15-minute retry run resumes the chain (see Resume) |
| Sweep cursor | The job saves the next continuation token in the Redis key `<BULL_PREFIX>:ticket-attachment-sweep:cursor`, with no TTL, before it enqueues the next job. The next job resumes from it. When the listing ends, the job deletes the key, and the next daily run starts at the first key. Redis is the store that the jobs already use (J08). A helper in `src/lib/` reads and writes the key, because a processor never imports ioredis (J07). If the key is lost, the sweep restarts at the first key: nothing breaks. The test reset clears it with the Redis test database. `ListObjectsV2` returns keys in UTF-8 binary order. A key written behind the cursor during a cycle is skipped in that cycle and checked in the next one. **Guarantee:** every key that exists for a whole cycle is checked in that cycle. While the queue accepts jobs, a cycle finishes the same day; after a queue outage it resumes within 15 minutes of recovery; an orphan is checked at most 2 days after its creation plus the outage time. When the next-job enqueue fails after its retries, the job logs an error with the saved cursor. Orphans are unreachable in the meantime (no row points to them), so the delay affects storage cost only. The job logs the length of each cycle (jobs and keys) |
| Resume | The 15-minute retry run also reads the sweep cursor. When a cursor exists and the sweep lock is free (no sweep job is running), it enqueues the next sweep job from that cursor, with the same cursor-derived `jobId`, so a queued job is not doubled (J03). So a failed chain resumes within 15 minutes after the queue accepts jobs again |
| Why a sweep and not a lifecycle rule | A lifecycle rule knows only the prefix and the age. Live files share the prefix, so it would delete them. The sweep compares with the database |
| Idempotent | The delete of a missing object is a success in S3 `[Likely]`. The row insert is unique on the key. A second run gives the same result (J03) |
| Lock | The sweep takes a Redis lock `SET NX EX` before it reads the cursor and releases it in `finally`, so one sweep job runs at a time. A job that finds the lock held ends and leaves the cursor as it is. The retry run needs no lock: it is idempotent and bounded |
| Visible state | The row is the state. A row with many attempts means a stuck delete |
| Ops items | The storage key pair also needs `ListBucket` on the prefix for the sweep. The page limit (10) and the page size (1000) are config values. A large bucket makes the chain longer (the bound above applies) |

## Web flow (delta)

| Item | Decision |
|---|---|
| Composer | An inline form at the end of the Balasan section, shown when `allowed_actions` holds `reply` ([ui.md](ui.md)) |
| Key | One `idempotency_key` for each page open on the create page, and one for the composer that resets after each success (FS10). A cut line, a 502, or a 413 keeps the key and the form content. A 409 `IDEMPOTENCY_CONFLICT` makes a new key |
| After a reply | The composer clears and the thread query reloads and goes to the last page. The ticket detail reloads to read the new `version` |
| After a delete | The detail and the thread reload |
| Open a file | A PNG or JPG file opens a viewer dialog and the image `src` is the link. A PDF file uses the tab-first recipe of the `file-upload` skill. A TXT file navigates the current tab to the link. The screen keeps the link only in the open viewer, and drops it on close |
| Link expired in the viewer | The image fails to load. The viewer shows its error state. "Coba lagi" asks for a new link, which the server logs again (BR30). The viewer never refreshes a link by itself |
| Both 409 codes and a 404 on an item | The same toast and a reload of the detail and the thread ([ui.md](ui.md) → Forms) |

## Jobs and cross-module calls

| Name | Kind | Detail | Status |
|---|---|---|---|
| Storage helper | `src/lib/` file | `s3.ts` (`putObject`, `deleteObject`, `presignGetUrl`) and `document-file.ts` (kind detection). Both are business-agnostic. Only a service calls them (ADR 0014) | planned |
| Idempotency helper | `src/lib/` file | `idempotency.ts` holds the request hash and the replay decision. It moves from the ticket module (ADR 0013) | planned |
| Reply and file code | sub-feature | A sub-feature `reply` under the `ticket` feature may import its parent (A02). The create service of the parent needs the file steps too, so the steps live in an `internal/*.shared.ts` file of the `ticket` feature that both import (A03). The plan fixes the file names | planned |
| Attachment cleanup | BullMQ Job Scheduler | See Cleanup job | planned |
| Person, ticket, and file reads | table reads inside the service | No import of another top-level feature (A02) | planned |

## Multiple IT staff per ticket

Implemented (`docs/plans/2026-12-18-ticket-multi-assignee.md`). See [assignment → Multiple IT staff per ticket](../assignment/README.md#multiple-it-staff-per-ticket) and [ADR 0025](../../../architecture/0025-ticket-helpers.md). A helper reads the thread, opens attachment links, and replies as IT (relation `team`); the helper check runs after the ticket lock; a helper never deletes a reply (BR38, BR39, AB25).

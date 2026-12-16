# Security review: ticket-reply-attachment, BE track (S3)

Scope: apps/api (sub-features `ticket/reply/`, `ticket/internal/`, `ticket/attachment-cleanup/`; `ticket.route.ts`, `ticket.controller.ts`, `ticket.service.ts`; `lib/s3.ts`, `lib/document-file.ts`, `lib/idempotency.ts`, `lib/sweep-cursor.ts`; `config/env.ts`, `config/queue.ts`; `worker.ts`; `scripts/verify-presign.ts`)
Skill: backend-security-review
Reviewer: claude:claude-sonnet-5-5 (BE executor, self-review of the builder; the CODE review by another model family follows)
Base: 4171fa4 (S2 BE head). Tasks: T7 to T20 (commits 7a14dba, 7077ed9, 1a6dcdf, 4a9a23f, a809562, 07e451e, 4e24329, 239bc23, a31c842, 8757fc8, ccbb387, a48842c, db8c4f2, 3c917fa) and the fix commits of F1 and F2.
Findings: none high. Two medium or low findings fixed (F1 the storage endpoint could be http in production, which would leak the signature of a presigned link; F2 the CI test jobs had no storage variables, so every API test would fail to start). F3 (the own SigV4 signer) is closed by fix dispatch 1: replaced by the AWS SDK presigner and proven against a local MinIO test bucket. Four findings accepted with a reason (F4 the retry run does one query for each row of a bounded batch; F5 a body of 16 MiB is buffered in memory; F6 an empty JSON delete body gives 400, not 422; F7 the plan limits AB14, AB15, AB23, AB25).
Remediation: F1 fixed test-first (a RED env case, then `env.ts` requires https for `S3_ENDPOINT` in production). F2 fixed by adding five dummy `S3_*` variables to the `backend-integration` and `backend-migration` jobs of `.github/workflows/sop-gate.yml` (an ownership deviation, named in the PR body). F3 fixed by fix dispatch 1 (commit c1a7455, ARC and user decision): the hand-written signer and its vector tests are deleted; `presignGetUrl` uses `getSignedUrl` of `@aws-sdk/s3-request-presigner` 3.1191.0 with `GetObjectCommand` (`ResponseCacheControl: "private, no-store"`, `ResponseContentDisposition`, `ResponseContentType`) and `forcePathStyle: true`. F4 to F7 need no code, with the reasons below.
Re-review: routes re-listed after the fixes (8 routes of S3 plus the changed create, all with the Requester gate). Affected tests green: `src/test/ticket/` 494 pass with `rate.limit` (the whole ticket folder), `src/test/lib/` and `src/test/queues/` green, `test:migration` 62 pass. `check:conventions` 0 error, `check:arch` 0 fail, `typecheck:heap` clean, `apps/api build` exit 0, `check:parity` 0 error. The scan `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` printed `security-quality: PASS (84 changed files, 1 security scope(s))` before this file; the final result is in the PR body. The scan base is 69203aa, so its diff includes the S1 and S2 commits until their PRs merge.
Re-review after fix dispatch 1: `bun apps/api/scripts/verify-presign.ts` (from `apps/api`, local MinIO test bucket whose name ends in `-test`, `S3_PRESIGNED_TTL_SEC=60`, values read from an env file outside the repo and not copied here) exited 0 with these lines:
```
PASS an inline PNG link answers inline, image/png, and private, no-store (AC37, AC58)
PASS a TXT link answers attachment and text/plain (AC54)
PASS a PDF link is inline (AC37)
PASS a link of a deleted object answers 404 (AC59)
PASS the object address with no signature is refused (AC38, BR20, AB25)
PASS ListBucket on the prefix works for the sweep (AC65)
PASS a link works before its expiry (about 55 s of 60) and fails after it (about 65 s) (AC55)
```
Status: PASS

## Routes reviewed: 9

Every route runs the Requester gate: `authenticate` (mount), `requirePerm(ticketing:role:requester)`, `requireRole("requester")`. The text `requirePerm(` stands in each registration (BSEC001, lesson of S2). The service reads the person row of the session `sub` first (403), then scopes every read and write by `requester_id` (404).

| Route | Gate and limits | Tests |
|---|---|---|
| `POST /api/app/tickets` (changed, multipart) | Requester gate, `bodyLimit` 16 MiB, the controller parses the text parts with the strict shared schema | 401, 403 ×7 callers, 201 and 200 replay, 409, 422 ×11, JSON body 422, 413 above 16 MiB while streaming, 413 for one file of 5,242,881 bytes, 4 files 422, refused file 422 with the index, 502, activity row without file name |
| `GET /api/app/tickets/:number` (changed, additive) | unchanged | S2 cases plus `attachments` and `allowed_actions` per status |
| `GET /api/app/tickets/:number/changes` (changed, additive) | unchanged | AC46 history rows without text |
| `GET /api/app/tickets/:number/replies` | Requester gate, `validate("param")`, `validate("query")` (take 1 to 100) | 401, 403 ×7, 404, 422 ×5 queries, paging, no secret field |
| `POST /api/app/tickets/:number/replies` | Requester gate, `bodyLimit` 16 MiB, `validate("param")`, controller parse | 401, 403 ×7, 404, 422 ×11 + repeated part + other part name + JSON, 201 and 200, 409 ×3, 413 ×2, 502, activity row |
| `DELETE /api/app/tickets/:number/replies/:reply_id` | Requester gate, `bodyLimit` 32 KiB, `validate("param")`, `validate("json")` | 401, 403 ×7, 200, 409 ×3, 404 with one body for four causes, 422, 413, activity row only on a change |
| `DELETE /api/app/tickets/:number/attachments/:attachment_id` | same | same set for a file |
| `POST /api/app/tickets/:number/attachments/:attachment_id/links` | Requester gate, `bodyLimit` 1 KiB, `validate("param")` | 401, 403 ×7, 201 with `Cache-Control: no-store`, 404 with one body for four causes, 404 deleted, 413, 422, one row for each issue |
| `PATCH`, `PUT`, `POST` on `/:number/replies/:reply_id` | no route | 404 from the router (BR7, AC11) |

The cleanup queue has no route. Its processor parses `job.data` with a strict empty schema and the job name with an enum (J06, BSEC005).

## Findings

| # | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | medium | `S3_ENDPOINT` could be `http:` in production. A presigned link holds its signature in the query string, so a link over http would leak it on the wire (A02, S04) | Fixed (6a26a92): `env.ts` refuses an http endpoint in production, with 3 env cases (refuse, accept https, accept http outside production) |
| F2 | medium | The CI jobs `backend-integration` and `backend-migration` set no `S3_*` variable. Since T9, `env.ts` refuses to start without them, so every API test would fail in CI (A02) | Fixed (d5a1502): five dummy values per job. Ownership deviation: `.github/workflows/` is outside the track paths. It is a separate `ci:` commit, and the PR body names it |
| F3 | low | Bun `S3Client.presign()` cannot set `response-cache-control`, and ADR 0014 decision 5 forces `private, no-store`. The first build signed the link with a hand-written SigV4 signer, not proven against a real bucket (A04, API10) | **Closed** (c1a7455): replaced by the AWS SDK presigner. T20 `verify-presign.ts` ran against a local MinIO test bucket (private, versioning off) and passed all 7 checks (see Re-review). QA AC55, AC59 are now backed by the script; AC60 (image load without bucket CORS) stays a browser check for QA |
| F4 | low | The retry run does a delete and a row write for each row (up to 100 rows, 5 at a time). It is a background job with a hard bound, not a request path (D09, S22) | Accepted |
| F5 | low | Hono `parseBody` buffers the whole request. The test of T18 measured a growth of 2.30 times the body for a body of 15.7 MB, below the 8 times limit of N11 (S22) | Accepted. `bodyLimit` stops the read at 16 MiB. Recorded in the ledger |
| F6 | note | A DELETE with a JSON content type and no body gives 400 (malformed JSON) from the platform validator, not 422. A body with no `version` gives 422 | Accepted. Same behavior as the S2 JSON routes. No data change |
| F7 | note | The plan accepts AB14 (upload flood, only the global limiter), AB15 (no virus scan, A2), AB23 (a link can be shared for 5 minutes), and AB25 as limits | Accepted, as the plan says. No code |

## Abuse-case walk

| Case | Result | Evidence |
|---|---|---|
| AB1, AB2, AB20, AB26 (guessed or foreign ids, mismatched pair, another sender's item) | ok: one 404 body for every cause, code of the item | `reply.delete.route.test.ts`, `attachment.link.route.test.ts`, `reply.delete.service.test.ts`, `attachment.delete.service.test.ts` |
| AB3 (type spoof) | ok: kind from the bytes, a PNG named `.pdf` stays png, an `.exe`, a GIF, a DOCX, a NUL script are refused | `document-file.test.ts`, `ticket.create.files.service.test.ts` |
| AB4 (size and count) | ok: 413 above 16 MiB while streaming, 413 for one file above 5,242,880 bytes before any put, 422 for a fourth file | route tests of create and reply |
| AB5, AB6, AB27 (double submit, key misuse, replay across tickets) | ok: one replay rule on the fast path, in the lock, and on P2002; parallel pair leaves one row and the loser deletes its objects | `reply.post.service.test.ts`, `ticket.create.files.service.test.ts` |
| AB7, AB8 (stored script, header and path injection) | ok: text stored as typed, the key is random, the header name has no CR, LF, quote, or path | `s3.test.ts`, `document-file.test.ts` |
| AB9 (tampered authority fields) | ok: strict schemas, 422 for `sender_id`, `role`, `status`, `created_at`, `ticket_number` | `reply.route.test.ts` |
| AB10, AB16 (wrong role, key loss) | ok: 403 for 7 callers on every route, no change | route tests |
| AB11 (wrong state) | ok: 409 for 6 statuses on reply, 4 final statuses on delete | service tests |
| AB12, AB13 (partial failure, cut upload) | ok: failed put deletes the stored objects, a forced insert failure leaves no row, a failed delete leaves one `orphan_upload` row with the key only | service tests, N9 trigger |
| AB17 (log leak) | ok: logger spies hold no text, no name, no link, no signature | `reply.post.service.test.ts`, `reply.delete.service.test.ts`, `attachment.link.service.test.ts` |
| AB18, AB19, AB21, AB22 (delete against a view, storage failure, re-post) | ok: `FOR SHARE` against `FOR UPDATE` held-lock races both ways, 200 with a cleanup row, a delete touches only its id | `attachment.link.service.test.ts`, delete tests |
| AB24 (link without a check) | ok: 404, the presign helper is not called, no row | link tests |

## Coverage (owasp.md)

- Idempotency: found and covered. Create keeps the S2 record on the ticket row; reply uses `(sender_id, idempotency_key)` with the hash of the ticket number, the text, and the file list. One replay rule on three paths. Deletes are no-ops when repeated (A12).
- Race conditions: found and covered. Every write locks the ticket row `FOR UPDATE` scoped by the requester; the link takes `FOR SHARE`. Held-lock tests for the order scope, replay, version, validator, and for link against delete.
- N+1: not found. The thread, the detail, and the sweep use one extra query for the files or for the known keys. The retry run is bounded (F4).
- A01 Access control / API1 / API5 / API7: found none. Every route has the Requester gate and a scope by `requester_id`. An item route returns one 404 body for every cause. Reads of IT roles do not exist in S3.
- A02 Misconfiguration / API8: found and fixed F1 and F2. Five storage variables have no default. The link lifetime accepts 60 to 600 seconds, so the Bun default of 24 hours never reaches the code.
- A03 Supply chain: two dependencies added by fix dispatch 1: `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`, both 3.1191.0 (official AWS packages). `bun audit` reports 3 advisories, all in other packages and none in the AWS packages: `minimatch` (2 moderate, through the dev tools `archunit` and `ts-morph`) and `vite` (1 critical, development server of `apps/web`). They exist without this change and need no S3 fix.
- A04 Cryptography: not found. No hand-written crypto remains: the SDK signs the link, and the signature was accepted by a real S3-compatible server (T20).
- A05 Injection: not found. Raw SQL uses tagged templates only (two `FOR UPDATE`/`FOR SHARE` selects). Names are cleaned, the Content-Disposition value is built from a safe ASCII fallback and an encoded name.
- A06 Insecure design / API6: not found. Delete keeps a tombstone and writes the history in the same transaction; the link row is written before the link exists (BR30).
- A07 Authentication / API2: not found. No new credential. `/api/app/*` takes a PASETO token only.
- A08 Data integrity: not found. Database CHECKs and unique indexes of the contract lock back every service rule; the composite key refuses a file that names a reply of another ticket (migration tests).
- A09 Logging and alerting: not found. Log lines and activity rows hold the ticket number, ids, and object keys only. The cleanup logs an error at 10 attempts, with the key.
- A10 Exceptional conditions: not found. A storage failure maps to a fixed 502 message and the objects are removed; a failed delete never fails the request after a commit.
- API3 Object properties: not found. Every answer is a mapped DTO. No `object_key`, hash, key, sender id, or ticket number leaves the API (tests assert it).
- API4 Resource consumption: F5. `bodyLimit` per route, 3 files, 5 MiB each, `take` at most 100, bounded sweep pages.
- API9 Inventory: not found. Eight endpoints are in `docs/modules/ticket/reply/api.md`. The Postman collection belongs to `ARC` (T34).
- API10 Third-party APIs: not found. The storage is the only external call. Every call has a timeout (30 s) and runs outside a transaction (D03, tests prove it with the sessions in `idle in transaction`).

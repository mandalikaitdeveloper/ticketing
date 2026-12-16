# 0014 Attachment storage and delivery

Status: Accepted (2026-12-16, start bundle of the plan `docs/plans/2026-12-16-ticket-reply-attachment.md`).

## Context

Slice S3 stores files for the first time. A Requester attaches up to 3 files to a new ticket or to a
reply. Slice S6 adds replies and files from the IT Staff and the IT Admin. Every later upload needs
the same answers: where the bytes live, how the type is decided, who may read them, how a person
gets them, and how they leave. The user chose private S3-type storage (README Q1) and a short
presigned link after the check of the right to read (Q4, Q4b). The tree has no storage code, no
storage variable, and no S3 package (README → Not found).

The choices below are the ones that S6 reuses and that a reviewer must not re-decide in each slice.

## Decision

1. **One private bucket, one helper.** The files live in one S3-type bucket with no public address.
   One helper file `apps/api/src/lib/s3.ts` (business-agnostic, A08) wraps `Bun.S3Client` and exports
   `putObject`, `deleteObject`, `listObjects` (for the sweep), and `presignGetUrl`. Only a service calls it. The object key is
   `ticket-attachments/<random UUID>.<kind extension>`. The original name never enters a key (S19).
2. **Configuration from the environment.** `src/config/env.ts` reads `S3_ENDPOINT`, `S3_REGION`,
   `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_PRESIGNED_TTL_SEC` (envalid, S04).
   The first five have no default. `S3_PRESIGNED_TTL_SEC` defaults to 300 and accepts 60 to 600, so a
   typing error cannot give the Bun default of 24 hours. `.env.example` holds placeholders, and the test environment sets dummy values.
3. **Upload order.** Checks, then the objects, then one database transaction, then cleanup. No storage
   call runs inside the transaction (D03). A failure after the first object deletes the objects of
   this request at once. A failed delete logs the key and inserts a `storage_cleanup` row, and a crash leaves the object to the daily sweep (BR12, A14). No row points to such an object, so it cannot be opened.
4. **The type comes from the content.** A helper `apps/api/src/lib/document-file.ts` reads the bytes
   and returns one kind: `pdf`, `jpg`, `png`, or `txt`, or nothing. PDF, JPEG, and PNG use their
   signature. TXT must be valid UTF-8 without a NUL byte (README A10). The caller passes the size
   limit. The database stores the kind, not the declared type (BR13). WebP, HTML, SVG, and office files are not
   kinds. This changes the template of the `file-upload` skill (WebP out, TXT in, limit as a parameter).
5. **Delivery by a presigned link.** The API never carries the bytes. For a view or a download it checks the
   right to read, writes the issue record (decision 6), and returns `{ url, expires_at }`. The link is a
   `GET` that lives `S3_PRESIGNED_TTL_SEC` seconds. The response is forced from the stored kind:
   `response-content-type` is `application/pdf`, `image/jpeg`, `image/png`, or `text/plain; charset=utf-8`.
   `response-content-disposition` is `inline` for `pdf`, `jpg`, and `png`, and `attachment` for `txt`. The
   header carries a safe file name: `filename*` in RFC 5987 form with an ASCII fallback, with the extension of
   the kind (BR17, BR19). The link forces `response-cache-control` to `private, no-store` (AWS, GetObject, <https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html>), so the browser does not keep the object after the link expires. The answer has `Cache-Control: no-store`.
6. **Every link is issued under a lock and recorded, and the link is not.** One short transaction locks the ticket row `FOR SHARE`, re-checks that the file is live, and writes the row. The presign runs after the commit. A delete holds `FOR UPDATE`, so the two never overlap. A table `ticket_attachment_links` takes one row for each issued
   link: the person, the file, the time, and the expiry. The row is written before the link is made. It holds
   no URL and no query string (BR30, BR21). The activity log keeps its own line without a URL. The activity log
   can be pruned (S17), so it cannot be the only record.
7. **Delete keeps a mark.** A delete sets `deleted_at` and clears the text and the file name in one transaction.
   After the commit the service deletes the objects. A failed object delete, here or after a lost or failed upload, inserts one row in `storage_cleanup`. A BullMQ Job Scheduler retries those rows every 15 minutes and keeps a row after 10 failed attempts (J02, J09). User choice D2 (2026-12-16).
8. **No scan, no proxy.** S3 runs no virus scan (README A2). No proxy or CDN stands in front of the bucket, so
   the link cannot carry `X-Content-Type-Options` or a CSP. For this reason TXT is `attachment` only. The
   remaining risks are the accepted rows AB15, AB23, and AB25.

Bucket requirements (an ops task, README → Open questions):

| Item | Value |
|---|---|
| Public access | Blocked at bucket level. No bucket policy gives public read |
| Encryption at rest | The S3 default (SSE-S3). A KMS key is an ops choice |
| Versioning | Off, so a delete removes the content (user choice D3, 2026-12-16) |
| CORS | None. A PDF and a TXT link open by navigation. A photo loads as an image `src` in the viewer (user choice D1). No script fetches a file `[Likely]`: a plain image load needs no CORS |
| Incomplete multipart uploads | A lifecycle rule aborts them after 1 day |
| Access logs | Restricted. A log line holds the signed query of a link (AWS "Auditing presigned URLs") |
| Credentials | One key pair with `PutObject`, `GetObject`, `DeleteObject`, and `ListBucket` on the prefix `ticket-attachments/` only |

## Consequences

- A presigned link is a bearer token. A person who holds it can use it until it expires, and nobody can revoke it.
  The window is `S3_PRESIGNED_TTL_SEC` seconds, and each issue is recorded (AB23).
- After a delete the item reads as deleted at once and no new link is issued. The object leaves storage in the delete itself or, when that fails, through the cleanup job. A delete cannot revoke a link that was issued before it. The window runs from the delete commit to the object erase. When the erase fails, the link works until it expires, and the scheduler removes the object later (AB19, accepted).
- The link log rows stay as long as the ticket. Tickets are never deleted (S2 A6), so S3 has no purge job.
- The environment now needs six storage variables in every environment, also in tests. A test never calls the bucket:
  a service test replaces `s3.ts` with `spyOn` (T01). One QA case uses a real S3-type test bucket (AC55, AC59).
- A crash between the first object and the commit leaves an object with no row. A daily sweep of the cleanup job lists the prefix and finds keys older than 1 day with no `ticket_attachments` row and no inventory row. It inserts a `storage_cleanup` row for each. A bucket lifecycle rule cannot do this, because live files share the prefix. The sweep pages with a continuation token saved in a Redis key, 10 pages a job, and each job enqueues the next one until the listing ends. The enqueue of the next job retries 5 times with backoff. Page size and page count are tuning values, not caps on the cycle. While the queue accepts jobs, a cycle finishes the same day; after a queue outage it resumes within 15 minutes of recovery; an orphan is checked at most 2 days after its creation plus the outage time. When the next-job enqueue fails after its retries, the job logs an error with the saved cursor. Orphans are unreachable in the meantime (no row points to them), so the delay affects storage cost only. The 15-minute retry run resumes a saved cursor when no sweep is running. A Redis lock allows one sweep at a time. The ops item is a `ListBucket` right on the prefix.
- A reply replay is scoped to the ticket of the URL. The reply hash holds the ticket number, the scope check runs before the replay read, and a key reused on another ticket gives 409. The unique index stays `(sender_id, idempotency_key)`.
- The inventory table `storage_cleanup` holds keys only, never a link. A key alone grants no access, because the bucket is private and a request needs a signature. It is a work queue, and a row leaves when the object is gone.
- The create request of S2 becomes multipart. This is a breaking change of the S2 contract (H06). The plan of S3
  updates the S2 callers in the same slice (`docs/modules/ticket/reply/api.md` → Contract changes).
- S6 reuses the helpers, the table, the link flow, and the cleanup job. S6 adds the sender role and the replies of IT. It
  adds no storage code.
- The request body limit of the API (16 MiB on the two upload routes) must also hold in front of it. A reverse proxy
  with a smaller `client_max_body_size` answers 413 with HTML before the API sees the request. This is an ops
  check (`TBD <!-- verify with ops -->`).

## Revisit when

- A virus scan becomes a requirement (A2). It adds a scan step between the checks and the objects.
- A proxy or CDN stands in front of the files. Then TXT and the other kinds can carry `nosniff` and a CSP, and a
  longer lifetime or a cookie-based link can replace the bearer link.
- `Bun.S3Client.presign()` cannot set `inline`, the forced type, or `response-cache-control`. The plan proves both against a real bucket before the build ends.
- A new kind (for example WebP or CSV) is added. HTML, SVG, and any scriptable type stay out, or become `attachment` only.
- A second bucket or a second prefix is needed. Then the helper takes the prefix as a parameter.

## Amendment 2026-12-17: the presigned link comes from the AWS SDK

The "Revisit when" condition on `Bun.S3Client.presign()` happened. During the S3 `be` track (T9), `presign()`
could not set `response-cache-control`, which decision 5 requires. The track first wrote its own SigV4 signer.
The user chose the AWS SDK presigner instead (orchestrator session, 2026-12-17).

- Decision 1 changes in one point: `presignGetUrl` in `apps/api/src/lib/s3.ts` uses `getSignedUrl` of
  `@aws-sdk/s3-request-presigner` with a `GetObjectCommand` of `@aws-sdk/client-s3` (path style). The command
  sets `ResponseCacheControl`, `ResponseContentDisposition`, and `ResponseContentType`. `Bun.S3Client` still
  does `putObject`, `deleteObject`, and `listObjects`.
- Decision 5 is unchanged: the link forces the type, the disposition, and `private, no-store`.
- Proof: `apps/api/scripts/verify-presign.ts` passed its 7 checks against a local MinIO with a `-test` bucket
  (inline PNG with `private, no-store`, TXT as attachment, PDF inline, 404 after delete, unsigned address refused,
  ListBucket, expiry at 60 seconds). Commits `c1a7455` and `f0707cc`, PR #110.
- New dependencies: `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` 3.1191.0 in `apps/api`.

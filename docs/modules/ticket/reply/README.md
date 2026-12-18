# Ticket reply and attachment

Status: implemented (contract `bead0f3`, [plan](../../../plans/2026-12-16-ticket-reply-attachment.md); BE merged in PR #110, `a7aae26`; FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).
Feature folder of the module `ticket`. This feature: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md). Module docs of S2: [README](../README.md), [ui.md](../ui.md), [api.md](../api.md), [data.md](../data.md), [flow.md](../flow.md). Decision records: `docs/architecture/0013-ticket-change-contract.md` and `docs/architecture/0014-attachment-storage-and-delivery.md`.
Owner modules: backend `apps/api/src/modules/application/ticket/`, contract `packages/shared/src/ticket/`, frontend `apps/web/src/features/ticket/`
Plans: none yet

Rule numbers in this file start at BR1 and AC1. "S1" means `docs/modules/department/README.md`. "S2" means `docs/modules/ticket/README.md`. A reference such as "S2 BR13" names a rule of that file.

## Purpose

A Requester must add information to a ticket after it exists, and must attach a screenshot or a document. Today the S2 ticket has text fields only. Slice S3 adds replies with the identity of the sender, attachments on create and on reply, and the removal of an own reply or attachment.

## Problem and impact

- **Problem.** The FRM mockup lets a Requester attach files only when the ticket is created. The Requester cannot send a screenshot that IT asks for later (FRM-IT-03 §XI no. 12). The mockup also stores a reply under the name "Anda", so the reader cannot tell who wrote it (§XI no. 13).
- **Who has it.** The Requester cannot add information or evidence to a ticket, and cannot take back a wrong one. The IT Staff and the IT Admin cannot read evidence from the Requester. They get this ability in S5 and S6.
- **Outcome.**
  1. A Requester posts a reply on an own ticket. The reply shows the sender and the time.
  2. A Requester attaches up to 3 files to a new ticket or to a reply.
  3. Only a person who may read the ticket views or downloads its attachments.
  4. A double submit of a reply creates one reply.
  5. A Requester removes an own reply or attachment while the ticket is still open. Everyone on the ticket sees a mark with the time.
- **Success signal.** QA cases TK-04, TK-05, KM-01 (the attachment part), and KM-04 (the reply part) of FRM-IT-03 §XXIII pass. PR-02 and PR-06 pass for the Requester part in S3. Their IT part is tested in S6 (see Forward notes).
- **Non-goals.** Replies by the IT Staff or the IT Admin (S6, Q2). Any status change by a reply: T10 and T13 belong to S6. Request info, solution note, and reopen reply kinds (S6). Internal IT notes (not in any release, FRM-IT-03 §XXV). Bell notification for a reply (S9). Attachments on an edit of the ticket. Edit of a reply (A11). Image conversion. A virus scan (A2). Organization isolation between deployments (open decision S09).
- **Affected modules and data.** New reply data and attachment data. The S2 create request (it becomes multipart, Q3; see Deviations). The S2 validator (reply and delete rows). The S2 history. The S2 detail screen (a reply thread). The `@ticketing/shared` contract. The private object storage (Q1). `docs/product-context.md` has no term for reply and attachment (A15).

## Codebase findings

CodeGraph: the index of the main checkout is at `main` 5de74ce and has no S1 or S2 file. The findings come from file reads of this worktree at `c27b0bf`. [Certain]

### Exists

- S2 tables `tickets` and `ticket_changes` are in the schema, and the S2 contract is locked at `dc727c2` (`docs/modules/ticket/data.md`; `packages/shared/src/ticket/ticket.schema.ts`). S2 BE and FE are not built.
- The S2 create endpoint is JSON, strict, with a body limit of 32 KiB (`docs/modules/ticket/flow.md` → Access gate step 4; `api.md` → Endpoints). It carries four fields and `idempotency_key`.
- The S2 validator is one pure table with three rows: create, edit, cancel. A later slice adds its row with its endpoint (ADR 0013 decision 1).
- The S2 write shape: one transaction, the ticket row locked, checks in a fixed order (ownership 404, version 409, validator 409, fields 422), then the write with `version + 1` and one history row (ADR 0013 decision 2; `flow.md` → Order of checks).
- The S2 `ticket_changes` row has a unique `(ticket_number, version)`. Its `before` and `after` hold copies of changed text (`data.md` → Data rules; ADR 0013 Consequences: "A history row holds a copy of the text that the Requester typed").
- The access chain now: `authenticate`, the per-action key of the route, `validate`, then the service scopes by the union of the key scopes (`flow.md` → Access gate; [rbac](../../rbac/README.md)). A person without the key gets 403 before any row read. A ticket outside the key scope, or a missing ticket, gets 404 (S2 BR12, BR13, rbac BR5). History: the S2 chain used `requirePerm(ticketing:role:requester)` and `requireRole("requester")`; replaced by rbac, 2026-12-17.
- ADR 0013 says: "S3 adds the same two columns to its reply table. The helper moves from the ticket module to `src/lib/` at that second use." (Consequences).
- A no-op edit answers 200 and changes nothing (S2 A1). S2 gives a repeated change a calm answer, not an error.
- The request sanitizer already accepts `multipart/form-data` on POST, PUT, and PATCH (`apps/api/src/middleware/sanitizer.ts:7`).
- `bodyLimit` from `hono/body-limit` is imported in `apps/api/src/middleware/rate.limit.ts:4`.
- The global limiter allows 100 requests per 15 seconds per identity in production (`apps/api/src/app.ts:78-90`). The global request timeout is 60 seconds (`apps/api/src/app.ts:75`).

### Reuse

- `AppError` classes, `sendSuccess`, `GetPagination`, `logActivity`, `validate`, `requirePerm`, `requireAnyPerm`, the S2 validator, the S2 history table, and the S2 idempotency pattern (ADR 0013).
- The cross-track skill `.agents/skills/file-upload/SKILL.md` and its references: the order "checks, storage, transaction, cleanup", the random storage key, the soft-delete shape (§3 Delete), and the test recipe with `spyOn` (§5, §7, `references/backend.md`).
- Frontend: `apiFetch` with `FormData`, `handleApiFormError`, and the form components of `apps/web/src/components/ui/` (`file-upload` skill §4).

### Affected

- The S2 create endpoint and its locked contract change (Q3; Deviations).
- The S2 validator, the S2 history change types, and `resetDatabase()` in `apps/api/src/test/setup.ts` (the new tables restrict the ticket, as in S2 data.md → Reference check, L137).
- The blast radius is small: no S2 code is built, so no caller exists yet. [Certain]

### Not found

- Any storage code. `apps/api/src/lib/` has no `s3.ts`, `document-file.ts`, `image.ts`, or `get.file.ts`. `apps/api/src/config/env.ts` and `apps/api/.env.example` hold no storage variable. No S3 package is in `apps/api/package.json`. `.agents/skills/file-upload/references/implementations.md` (Drift) confirms that none of these files exists yet. [Certain]
- Any reply, comment, or attachment table, schema, route, or screen.
- Any virus scan, any retention rule for files, and any code that sets `Content-Disposition`.
- A magic-byte check for TXT. The helper pattern of the skill detects PDF, PNG, JPEG, and WebP only (`references/backend.md`, library helpers). The FRM allows PDF, JPG, PNG, and TXT. [Certain]

### Practice

Upload rules:

- Practice: an upload needs an extension allowlist, a content check that does not trust the declared type, a generated file name, a size limit, storage on another server or outside the web root, and a scan when possible. OWASP, "File Upload Cheat Sheet", <https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html> (read 2026-12-16). The page names no rule for `Content-Disposition`, SVG, or HTML. The FRM matches the first four points (§XV Lampiran). The scan is not in the FRM (A2). [Certain]
- Practice: object-level authorization. Check on each request that the caller may read that object. OWASP API Security Top 10 2023, API1, <https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization> (cited in S2). An attachment id is a second object id on top of the ticket number. [Certain]
- Practice: a repeated post needs a key. IETF draft `Idempotency-Key` header, <https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/> (draft 09, cited in S2). The repo rule S11 wins: another payload gives 409 `IDEMPOTENCY_CONFLICT` (S2 A2). [Certain]
- Practice: collect and keep personal data only as far as the purpose needs. UU 27/2022 Pasal 16 ayat (2) and Pasal 43, <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022> (article numbers from a secondary summary, as in S2). A screenshot can show personal data. The delete of Q5 helps this need. [Likely]
- Practice: a support product keeps a posted comment unchangeable for the agent, and offers a logged redaction for sensitive text. Zendesk developer docs, "Ticket comments", <https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_comments/> (search result summary only; the page was not opened). The user chose another path for the Requester (Q5): delete of the own item, with a visible mark. [Likely]

Viewing and downloading a private S3 object (research for Q4 and Q4b, 2026-12-16; the user chose option 1 of Q4b):

- Practice: a presigned URL is a bearer token. Anyone who holds it can use it until it expires, and the URL can be used many times. AWS, "Download and upload objects with presigned URLs", <https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html> (read 2026-12-16). [Certain]
- Practice: S3 checks the expiry when the request arrives. A download that started before the expiry continues. A restart after the expiry fails. Same page. [Certain]
- Practice: a presigned URL lives at most 7 days for an IAM user, 12 hours from the console, and no longer than the temporary credential that signed it. Same page. The expiry is a ceiling, not a recommendation. [Certain]
- Practice: S3 logs record the signer, not the person who uses the URL. AWS advises to authorize the application user first, then record the issuance (user, key, time, expiry) before it returns the URL, and to never record the URL itself. The `Request-URI` in S3 access logs holds the signed query, so the log destination needs restricted access. Same page, section "Auditing presigned URLs". [Certain]
- Practice: a short lifetime is practical: "60 seconds is practical given the right conditions". A presigned request lets the browser talk to S3 directly, so the application server does not carry the bytes. A query string is more often treated as metadata (and logged) than a header. AWS Prescriptive Guidance, "Overview of presigned URLs", <https://docs.aws.amazon.com/prescriptive-guidance/latest/presigned-url-best-practices/overview.html> (read 2026-12-16). [Certain]
- Practice: a signed `GetObject` request can override the response headers with `response-content-disposition` and `response-content-type`. The overrides need a signed request or a presigned URL, and an anonymous request cannot use them. The list of `response-*` parameters holds `cache-control`, `content-disposition`, `content-encoding`, `content-language`, `content-type`, and `expires`. It holds no parameter for `X-Content-Type-Options` or `Content-Security-Policy`. AWS, "GetObject", <https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html> (read 2026-12-16). So a direct S3 link cannot carry `nosniff` or a CSP, unless a proxy or CDN adds them. [Certain for the list; Likely for the conclusion]
- Practice: `Bun.S3Client.presign()` accepts `expiresIn`, `method`, `type` (sets `response-content-type`), and `contentDisposition`. The default expiry is 24 hours, so the code must set a short value. The page shows `attachment` only and does not document `inline`. Bun docs, "S3", <https://bun.sh/docs/api/s3> (read 2026-12-16). [Certain]
- Practice: `attachment` makes the browser download the file. `inline` shows it. A `filename` is untrusted. Use `filename*` for non-ASCII names and strip path parts. MDN, "Content-Disposition", <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Disposition> (read 2026-12-16). [Certain]
- Practice: with `X-Content-Type-Options: nosniff` the browser trusts the declared type. Without it, a file served as `text/plain` that holds HTML can run as HTML, and that is a stored XSS on the origin that serves it. MDN, "X-Content-Type-Options", <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options> (read 2026-12-16). The server must also send a correct `Content-Type`. [Certain]
- Practice: `Content-Security-Policy: sandbox` (without `allow-scripts` and `allow-same-origin`) gives the served resource an opaque origin and blocks its scripts. MDN, "CSP: sandbox", <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/sandbox> (read 2026-12-16). The page gives no guarantee for a PDF or a text file in a browser viewer, so a test per browser is needed. [Likely]
- Practice: S3 applies SSE-S3 (AES-256) to every new object. This is automatic since 5 January 2023, free, and cannot be turned off. AWS, "Default encryption FAQ", <https://docs.aws.amazon.com/AmazonS3/latest/userguide/default-encryption-faq.html> (read 2026-12-16). Encryption at rest needs no feature work; a KMS key is an ops choice. [Certain]
- Practice: CORS rules apply when JavaScript of one origin calls another origin (the page's scenarios are `GET` and `PUT` from page scripts and web fonts). AWS, "Using cross-origin resource sharing (CORS)", <https://docs.aws.amazon.com/AmazonS3/latest/userguide/cors.html> (read 2026-12-16). The page does not say that a plain link or an `<img>` needs CORS. So a link or an image needs no bucket CORS, and a `fetch` of a file from the web app does. [Likely]
- Practice: the repo skill returns `{ url, expires_at }` from a service that checks the owner first and then calls `presignUrl(key, ttl, { contentDisposition })`. The TTL is `S3_PRESIGNED_TTL_SEC`, with no value fixed in the skill. The skill builds an `inline` header and the web opens the URL in a new tab after a protocol check (`.agents/skills/file-upload/SKILL.md` §3, §4 and `references/backend.md`, Service download). [Certain]
- Finding: BR13 already limits the types to PDF, JPG, PNG, and TXT. HTML, SVG, and office files cannot be stored. So the "attachment only" list for stored XSS (HTML, SVG, office) is empty in S3. The remaining risk is a spoofed file: HTML inside a `.txt`, or a polyglot PDF. The server sets the response type from the detected content (BR13), not from the declared one. [Likely]
- Finding: a file served from the S3 domain is cross-origin to the web app, so a script in it cannot read the cookies or the memory of the app. A file served by the API itself is same-origin, so it needs `nosniff` and a sandbox CSP. [Likely]

Company rules: FRM-IT-03 §IV (matrix: "Membalas tiket"), §XI no. 12 and 13, §XIII (`ticket_comments` with `body varchar(2000)`, `ticket_attachments`), §XIV (multipart create, `POST .../comments`, `GET /api/attachments/{id}`, 413), §XV (Lampiran, Keamanan, one transaction, `version`), §XVII, §XXIII (TK-04, TK-05, PR-02, PR-06, TP-07, KM-01, KM-04), §XXV, and the SA draft (F-06, NF-04, WB-10, BB-08, BB-23). The skill `file-upload` numbers (50 MiB, 30 active files, PDF, JPEG, PNG, WebP) are an example for another feature and do not replace the FRM numbers (`SKILL.md` §2).

### Recommendation (after round 1)

1. Reply and delete for the Requester only (Q2), with the S2 write shape (BR11).
2. Keep the FRM attachment limits (BR13 to BR15). Store a post and its files together or not at all (BR12).
3. Store files in a private S3-type bucket (Q1). Serve files by a short presigned link after the check (Q4b, BR19).
4. Check the right to read on every view and download, before any link or byte leaves (BR18).

### Weak points of the request

Status after round 1:

1. **Storage config does not exist (D8 decided, Q1).** The tree has no storage helper, no storage env variable, and no S3 package (see Not found). A bucket, a key pair, and an endpoint are an ops task. It stays a design and ops item for `ARC`: name the env variables, the helper, and the test double. Slice S3 cannot be built before the bucket exists in a test and a dev environment.
2. **A reply by a Requester has no reader until S5, and IT cannot answer until S6.** S2 Q2 and S2 BR13 give IT no read of a ticket before S5 and S6. Q2 keeps S3 to the Requester. The IT reply is a forward note for S6 (below). Until then a reply is a note that nobody in IT answers. PR-02 and PR-06 pass fully only after S6.
3. **View in the browser contradicts the FRM text (decided, Q4 and Q4b).** FRM §XV says: "Unduhan selalu melewati API dan dikirim dengan Content-Disposition: attachment". The user chose a view in the browser (Q4) by a short presigned link (Q4b). PNG, JPG, and PDF open inline. TXT is `attachment` only, because an S3 link cannot carry `nosniff`. This is a deviation from the FRM (Deviations). The accepted costs are the bearer-link window of about 5 minutes (AB23) and the missing scan (A2).
4. **The FRM file types do not fit the helper of the skill.** TXT has no signature, so the content check needs another test (A10). WebP is in the helper and not in the FRM.
5. **Create becomes multipart (Q3).** The S2 contract at `dc727c2` is JSON with a 32 KiB limit. This is a deviation from a locked contract. S3 changes it in its own contract lock (Deviations), not as an S2 edit. S2 BE and FE are built against the locked JSON contract first, so the S3 lock changes code that exists then. [Likely]
6. **The skill pattern adds rules that the FRM never asked for.** The skill holds an active-file limit of 30, a `title` per file, and `expected_version`. Q5 chose the delete with a mark, close to the skill tombstone. The limit of 30 and the title are not adopted.
7. **The global rate limiter does not bound upload cost.** At 100 requests per 15 seconds, one identity can send 100 × 3 × 5,242,880 = 1,572,864,000 bytes (about 1.46 GiB) in 15 seconds. Rules S15 and S22 ask for a limit on abuse-prone endpoints. A3 keeps the global limiter (S2 Q9) and accepts the risk.
8. **The 60-second request timeout can cut a slow upload.** `app.ts:75` sets 60 seconds. A body of 3 × 5,242,880 = 15,728,640 bytes on a line of 1 Mbit/s (125,000 bytes per second) needs 15,728,640 / 125,000 ≈ 126 seconds. The upload fails and the form must keep its content (TK-06).
9. **"5 MB" has two readings.** A1 fixes 5 MiB = 5,242,880 bytes.
10. **An attachment is personal data.** Q5 lets the Requester remove it. Files that nobody removes stay as long as the ticket (A5).
11. **No virus scan.** A2 keeps the FRM scope. The user now wants a view in the browser, so a malicious PDF reaches the viewer. The type check and the viewer sandbox of the browser are the only guards. This is an accepted risk, shown at the start bundle.
12. **A reply carries the ticket version (A4).** A Requester who edits the ticket in a second tab gets 409 `STALE_VERSION` on the reply. The form keeps its text and reloads the ticket.
13. **The S2 password warning covers the description only.** A6 extends it to the reply form.
14. **Delete can hide evidence.** The Requester can remove a reply or a file after the IT team saw it (from S5 and S6). The mark and the history (who, when) stay. The content does not. IT may have downloaded it already. AB18.
15. **"Removed from storage" is a promise that storage may break.** If the bucket keeps old versions, or backups exist, a deleted file stays somewhere. If the delete call fails after the database mark, the object stays until the cleanup job removes it. A14 and BR26 set the rule. The bucket versioning and backup choice are an ops item for `ARC`. [Guessing]
16. **Conflicts with S1 or S2.** Only two: S2 BR13 (a holder of IT keys only gets 403, so IT cannot reply; this is history, and S6 and rbac replace it) and the locked create contract (point 5). The S2 "sub kanban" note (S2 Q8) does not restrict replies or delete.

## Deviations

| Source text | Deviation | Decided by |
|---|---|---|
| S2 locked contract: `POST /api/app/tickets` is JSON, strict, 32 KiB body limit (`docs/modules/ticket/api.md`; ADR 0013) | Create becomes multipart: the four fields, `idempotency_key`, and up to 3 files in one request. One refused file refuses the whole request (BR12). The body limit rises to fit 3 files of 5 MiB plus the text. S3 makes this change in its own contract lock (`ARC`, ADR 0013 consequences, rules H06 and H07). It is not an S2 edit. A create without a file stays valid | user Q3; FRM-IT-03 §XIV, §XV, TK-05 |
| FRM-IT-03 §XV (Lampiran): "Unduhan selalu ... Content-Disposition: attachment" | A file can be viewed in the browser as well as downloaded. PNG, JPG, and PDF open inline. TXT is `attachment` only. The file reaches the browser by a presigned S3 link of about 5 minutes, made after the check of the right to read (BR19) | user Q4, Q4b |
| FRM-IT-03 §IV, §VII: no delete of a reply or an attachment | The Requester removes an own reply or attachment while the ticket is open (BR25) | user Q5 |
| FRM-IT-03 §IV matrix: IT Staff and IT Admin reply | Only the Requester replies in S3 | user Q2 |

## Forward notes (not S3 rules)

- S6 (Q2). The IT reply (IT Staff on the assigned ticket, IT Admin on all) and the status effects T10 and T13 belong to S6. The orchestrator assigned the IT reply to S6, which depends on S3 and S5. S5 runs in parallel and cannot use the S3 tables. S6 then adds the validator rows and the IT part of PR-02 and PR-06.
- S5. The IT Admin reads a ticket with its replies and attachments from S5. The read of reply data by IT needs the S3 tables, so the S5 detail either waits for S3 or shows no thread. S5 and the orchestrator decide.
- S2 Q8. "Sub kanban" is not used in any S3 rule.

## Actors and permissions

S3 adds no permission key (S1 BR11). BR23 names the gate of each route. Scope follows S05. This table holds the rules after S6.

| Actor | Can | Permission key | Scope (S05) | Status |
|---|---|---|---|---|
| Holder of the Requester keys | Reply on an own ticket, attach files on create and on reply, view and download the attachments of an own ticket, delete an own reply or attachment | `ticket:read-own`, `ticket:reply-own`, `ticket:create` | own tickets | implemented (rbac) |
| Holder of the IT Staff keys | Read the thread and the files, and reply, on an assigned ticket. No delete (S6 BR3, BR10, BR17) | `ticket:read-assigned`, `ticket:reply-assigned` | assigned tickets | implemented (rbac) |
| Holder of the IT Admin keys | Read the thread and the files, and reply, on any ticket. No delete (S6 BR3, BR10, BR17) | `ticket:read-all`, `ticket:reply-all` | all tickets | implemented (rbac) |
| `is_system` account | Passes non-actor keys (`ticket:read-all`). `ticket:reply-all` is an actor key, so it does not reply without holding it (rbac BR8) | none | per key held | implemented (rbac) |
| Person with several presets | The union of the keys and the scopes (rbac BR7) | all held keys | union | implemented (rbac) |
| Person that lost the Requester key | 403 on replies, views, and deletes. The data stays (S2 BR27) | none | none | implemented |

A system position passes every permission check. Do not use it to show a 403 or a hidden control.

## Scope

In scope:
- A Requester posts a text reply on an own ticket (BR1 to BR6). S6 adds the replies of IT and two more statuses.
- Each reply shows the sender, the sender label, and the time (BR6).
- Attachments on create and on reply, with the FRM limits (BR12 to BR17).
- A view and a download of an attachment with a check of the right to read (BR18, BR19).
- Delete of an own reply or attachment, with a visible mark (BR25 to BR30).
- An idempotency key on a post, and the ticket version on a reply and a delete (BR10, BR11).

Out of scope: see Non-goals and Forward notes.

## Business rules

One rule per row. "A1" to "A15" are ASSUMPTION rows in `Clarifications`. No rule is pending a question.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | The Requester, the assigned IT Staff, and every IT Admin post a reply (S6 BR10). Each needs the reply key of that scope: `ticket:reply-own`, `ticket:reply-assigned`, or `ticket:reply-all`. A person with several keys gets the union. Only `ticket:reply-own` allows the delete of an own reply or attachment. The reply keys are actor keys, so an `is_system` account without one does not reply and does not delete. | S2 BR1, BR13, BR27; user Q2; S6 BR10, BR17 (replaces "only a Requester replies"); rbac BR4, BR7, BR8 | guard | implemented |
| BR2 | A Requester acts only on an own ticket. A ticket of another person gives 404, the same answer as a missing ticket. | S2 BR12; rule S05; OWASP API1; FRM NF-02 | service | implemented |
| BR3 | A reply has a text of 1 to 2000 characters after trim. The count is that of the shared schema (as in S2 A5). The text is plain text. | FRM-IT-03 §XIII (`body varchar(2000)`), §VII T10 ("Isi balasan wajib"); S2 A5 | shared schema | implemented |
| BR4 | A reply is allowed while the ticket status is `new`, `in_progress`, or `waiting_requester`. Any other status gives 409 `INVALID_STATUS_TRANSITION`, also `cancelled` (final, S2 BR21). In `resolved` the Requester has "Masih Bermasalah" and no reply (S6 BR11). | FRM-IT-03 §VII (T10, T13), TP-07; ADR 0013 decision 1; `docs/prd/README.md` S6; S6 BR10, BR11 (replace "only while `new`") | validator | implemented |
| BR5 | A reply never changes the priority. It changes the status in one case only. The answer of the Requester on a `waiting_requester` ticket (T10) sets `in_progress` and moves the target (S6 BR12, BR13). A reply of IT changes no status. "Masih Bermasalah" (T13) is a separate action of S6. | `docs/prd/README.md` (S3 has no transition; S6 has T10, T13); FRM §VII; S6 BR12, BR13 | service | implemented |
| BR6 | The server sets the sender (the logged-in person), the ticket, the time, and the sender label (`sender_role`) at that time. They never come from input. The screen shows the current name of the sender (S1 A6) and the stored sender label. | FRM-IT-03 §XI no. 13; rule S10; S1 A6; `docs/modules/ticket/data.md` (a history row records what the user saw); A8 | service | implemented |
| BR7 | Nobody edits a reply. A wrong reply is deleted (BR25) and posted again. | user Q5 (the answer names delete only); A11 | scope | implemented |
| BR8 | Every reply is visible to each person who may read the ticket. No reply type is hidden from the Requester. The readers are the Requester of the ticket, the assigned IT Staff, and every IT Admin (S6 BR3). | FRM-IT-03 §XXV (no internal IT notes); S2 BR13; S6 BR3, BR15 | service | implemented |
| BR9 | The ticket detail shows the replies in time order, oldest first, paged from the server, 20 rows a page. Each row shows sender, sender label, time, text, and attachments, or the mark of BR26. | FRM-IT-03 F-06, §XVII; S2 D3 (history paged, 20 rows); A7 | service + web | implemented |
| BR10 | A post (a create with files, or a reply) carries an `idempotency_key` (UUID) made once per form open. The same key and the same content return the first result (200) and create nothing new. The key is scoped per person. Another content gives 409 `IDEMPOTENCY_CONFLICT`. A missing key gives 422. The replay check runs before the version check (BR11). | Rule S11, T08; ADR 0013 decision 4 and Consequences; S2 BR26, A2 | service + DB constraint | implemented |
| BR11 | A reply and a delete follow the S2 write shape. The request carries the `version` that the client read. A different version gives 409 `STALE_VERSION` and changes nothing. A missing version gives 422. A success raises the ticket version by 1, sets the time of the latest change (the list order is S2 BR14), and writes one history row with the actor, the time, and the kind. The history row holds no text of the reply. | FRM-IT-03 §XV, NF-05, NF-06; ADR 0013 decisions 2 and 3; S2 BR23, BR29; A4 | service transaction | implemented |
| BR12 | A post (a create or a reply) and its files are stored together or not at all. A refused file refuses the whole post: no ticket, no reply, no attachment row. The checks run before any object is put, so a refused file puts nothing in storage. The Requester fixes the post and sends it again. A failed write keeps no ticket, reply, or attachment row, and its uploaded objects are deleted at once. When that delete fails or the process stops, the cleanup job (`storage_cleanup`) or the daily sweep removes them later. No row ever points to such an object, so it cannot be opened. | user Q3; FRM-IT-03 §XIV, §XV (one transaction), TK-05; `file-upload` SKILL.md §7 | service transaction | implemented |
| BR13 | An attachment is a PDF, JPG, PNG, or TXT file. The server decides the type from the content, never from the declared type. The extension of the name must be `.pdf`, `.jpg`, `.jpeg`, `.png`, or `.txt` (any case), and it must match the type of the content. Any other file is refused with a reason. | FRM-IT-03 NF-04, §XV ("bukan hanya ekstensinya"), TK-05; OWASP File Upload (extension allowlist); rule S19; A10; user decision 2026-12-17 (`bugfix/frm-audit-gaps`) | service | implemented |
| BR14 | One post carries at most 3 files. A fourth file is refused. | FRM-IT-03 NF-04, TK-05 | shared schema + service | implemented |
| BR15 | A file has 1 byte or more and at most 5 MiB (5,242,880 bytes). A larger file gives 413. An empty file is refused. | FRM-IT-03 NF-04, WB-10, §XIV (413); A1 | service + body limit | implemented |
| BR16 | Attachments are optional on create and on reply. A reply with files still needs its text (BR3). The ticket edit of S2 carries no file. | FRM-IT-03 F-03, §XI no. 12, §XVII, T10; S2 BR28 | shared schema | implemented |
| BR17 | The storage name is random. The original name is data only: it is cut to 255 characters, shown as text, and never used as a path. | FRM-IT-03 §XV; rule S19; MDN | service | implemented |
| BR18 | A view or a download needs the right to read the ticket. A person without it, or an attachment that is not of that ticket, gives 404, the same answer as a missing attachment. The readers are those of BR8. An IT Staff who is not the assignee gets 404 (S6 BR3). | FRM-IT-03 KM-01, NF-02, §XIV (`GET /api/attachments/{id}`); S2 BR12, BR13; rule S05; OWASP API1; S6 BR3 | service | implemented |
| BR19 | A person who may read the ticket views a file in the browser and downloads it. The API checks the right to read (BR18) first and then returns a presigned S3 link that is valid for about 5 minutes (A16: 300 seconds). A request of a person without the right gets 404 and no link is made. The link forces the response type from the detected content (BR13), never from the declared one. PNG, JPG, and PDF are sent with `inline`. TXT is sent with `attachment` only. The link also forces `response-cache-control` to `private, no-store`, so the browser does not keep the object after the link expires. Every link carries the safe file name (BR17). The link is not stored. | user Q4, Q4b (option 1); AWS presigned URL docs and GetObject `response-*` parameters (Practice lines); `file-upload` SKILL.md §3 | route + service | implemented |
| BR20 | Files live in private S3-type object storage. No public address exists for a stored file. | user Q1 (option 1); FRM-IT-03 §XII ("lokasi privat"); rule S19 | storage config | implemented (Ticketing part: `apps/api/src/test/lib/s3.test.ts` AC38; the bucket policy that refuses an unsigned read is an ops check) |
| BR21 | A log line never holds the content of a file, the text of a reply, or a link that gives access to a file. | FRM-IT-03 §XV (Keamanan); rule S03; AWS presigned URL auditing | logger | implemented |
| BR22 | The text of a reply and the name of a file show as text. A tag or a script never runs. | FRM-IT-03 NF-03, KM-04; S2 BR10; OWASP XSS Cheat Sheet (cited in S2) | web + shared schema | implemented |
| BR23 | The reply, thread, and file routes use the ticket reader gate (S6). The two delete routes use the S2 Requester gate. All of them use the global rate limiter. The route body limit is set to fit 3 files of 5 MiB plus the text. S3 sets no quota per person. | S2 BR31, Q9; `apps/api/src/app.ts:78-90`; A3 | middleware | implemented |
| BR24 | Times are stored in UTC and shown in Asia/Jakarta. | FRM-IT-03 §XIII; S2 BR18 | web + DB | implemented |
| BR25 | A Requester deletes an own plain reply or an own attachment while the ticket status is `new`, `in_progress`, or `waiting_requester`. In `resolved`, `closed`, `rejected`, or `cancelled` the delete gives 409 `INVALID_STATUS_TRANSITION`. An attachment of the create request counts as an own attachment. An explanation of "Masih Bermasalah" and its files stay: their delete gives 409 (S6 BR17). | user Q5 (while the ticket is not `resolved`, `closed`, `rejected`, or `cancelled`); S2 BR21; S6 BR17 | validator + service | implemented |
| BR26 | After a delete, everyone who may read the ticket sees the mark "Balasan dihapus" (for a file: "Lampiran dihapus") with the time of the delete. The item reads as deleted at once and no new link is issued. The text shows nowhere, and no copy stays in the history or in a log. The object leaves storage in the delete itself or, when that fails, through the cleanup job (A14). A link issued before the delete works at most until the object is erased (AB19). The mark, the actor, and the time stay. | user Q5 (option 1 of the follow-up); BR11; BR21; A14 | service | implemented |
| BR27 | A delete of a reply or an attachment of another person gives 404, the same answer as a missing item. A delete in a final status gives 409 (BR25). A delete of an item that is already deleted gives 200 with no change (A12). | user Q5; S2 BR12, A1; A12 | service | implemented |
| BR28 | A delete of a reply deletes its attachments too. A delete of one attachment leaves the reply text. | A13 | service | implemented |
| BR29 | A view or a download of a deleted attachment gives 404. | BR26; BR18 | service | implemented |
| BR30 | Each issued link writes one log row with the person, the file, and the time (and the expiry). The row holds no link and no query string. | user Q4b; AWS "Auditing presigned URLs" (record the issuance, never the link); BR21 | service + logger | implemented |
| BR31 | Each attachment stores its uploader (`uploader_id`, the person who sent the post). Old rows get the sender of the reply, or the requester of the ticket when the file belongs to the ticket create. A file delete checks the stored uploader | FRM-IT-03 §XIII `ticket_attachments.uploader_id`; `docs/prd/frm-it-03-rev01.md` section 2 item 2 (user, 2026-12-17) | migration + service | implemented |

## Acceptance criteria

QA scope: black box AC1 to AC68, white box BR1 to BR31 (QA report in `docs/qa/`).

The `Screen` column uses the screen names of [ui.md](ui.md) → Screens: create ticket, ticket detail, photo viewer (dialog), delete reply (dialog), and delete attachment (dialog). A `-` means that no screen is involved. The reply form is a part of ticket detail.

Example persons as in S2: Rina and Dani (Requester), Gita (Requester, no department), S1 (IT Staff), A1 (IT Admin), Z (`is_system`, no Ticketing key), Eka (the Requester keys and the IT Staff keys). Ticket 7 is a `new` ticket of Rina at version 1. Ticket 8 is a `cancelled` ticket of Rina. Ticket 9 is a `new` ticket of Dani. Test files: `foto.png` (a valid PNG of 200,000 bytes), `scan.pdf` (a valid PDF), `foto.jpg` (a valid JPEG), `log.txt` (valid UTF-8 text), `virus.pdf` (the bytes of an `.exe` file renamed to `.pdf`).

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1, BR3, BR5, BR6 | Given ticket 7 is at version 1, when Rina replies with a new key, version 1, and the text "Sudah saya restart, printer tetap mati", then the answer is 201, the reply holds the text, Rina as sender, and the sender label Pemohon, and the ticket status stays `new`. | ticket detail | route test + QA black box |
| AC2 | BR1 | Given ticket 7 of Rina is `new` with no assignee, when A1 (IT Admin) replies, then the reply is stored (S6 BR10). When Z (`is_system`, no reply key) replies, then the answer is 403. When S1 (IT Staff) or Eka (Requester and IT Staff keys) replies, then the answer is 404. When A1, S1, or Z deletes a reply of Rina, then the answer is 403. When Eka deletes it, then the answer is 404, because the ticket is not hers. Nothing changes. | - | route test |
| AC3 | BR1 | Given no session, when a request posts a reply, then the answer is 401. | - | route test |
| AC4 | BR2 | Given Dani is a Requester, when he replies on ticket 7 (a ticket of Rina), then the answer is 404 with the body of a missing ticket, and no reply exists. | - | route test (KM-01) |
| AC5 | BR3 | Given Rina sends a text of 2000 "a", then the reply is stored. With a text of 2000 "a" followed by 2 spaces (2002 characters), the reply is stored too: the count is after trim (2000). | ticket detail | service test |
| AC6 | BR3 | Given Rina sends a text of 2001 "a", an empty text, or a text of only spaces, then the answer is 422 with a message on the text, and no reply exists. | ticket detail | route test |
| AC7 | BR4 | Given ticket 8 is `cancelled`, when Rina replies on it, then the answer is 409 `INVALID_STATUS_TRANSITION` and no reply exists. | ticket detail | route test (TP-07) |
| AC8 | BR4 | Given a fixture ticket of Rina in each status `resolved`, `closed`, `rejected`, and `cancelled`, when Rina replies on each, then each answer is 409 `INVALID_STATUS_TRANSITION` and no reply exists. The replies on `in_progress` and `waiting_requester` are S6 AC29 and AC30. | - | service test |
| AC9 | BR5 | Given ticket 7 is `new` with an empty priority, when Rina has posted a reply, then the status is still `new` and the priority is still empty. | ticket detail | service test |
| AC10 | BR6 | Given Rina sends a reply request that also holds `sender_id`, `sender_role`, `role`, `created_at`, or `status`, then the answer is 422 and no reply exists. | - | route test |
| AC11 | BR7 | Given Rina owns a reply on ticket 7, when she sends a PATCH request for the reply, then the answer is 404 (no route exists) and the text does not change. | - | route test |
| AC12 | BR8 | Given Rina posted two replies on ticket 7, when she opens the ticket, then both replies show with the name and the sender label. | ticket detail | QA black box (PR-02, Requester part) |
| AC13 | BR9 | Given Rina posts the reply "pertama" and then the reply "kedua" on ticket 7, when she opens the ticket, then "pertama" shows above "kedua". | ticket detail | service test |
| AC14 | BR9 | Given ticket 7 has 21 replies, when Rina opens page 1 and page 2 of the thread, then page 1 shows 20 replies and page 2 shows 1 (the 21st). | ticket detail | service test |
| AC15 | BR10 | Given Rina posted a reply with key K, when she sends the same request with key K again, then the answer is 200 with the first reply, and only one reply exists. | - | service test (T08) |
| AC16 | BR10 | Given Rina posted a reply with key K, when she sends key K with another text or another file set, then the answer is 409 `IDEMPOTENCY_CONFLICT` and the count of replies is unchanged. The same holds when the other request loses inside the transaction or on P2002: it answers 409 (or 200 for the same hash and ticket) and deletes the objects it uploaded. | - | service test |
| AC17 | BR10 | Given Rina sends a reply without `idempotency_key`, then the answer is 422 and no reply exists. | - | route test |
| AC18 | BR10 | Given Rina posted a reply with key K, when Dani posts a reply on ticket 9 with the same key K, then Dani gets 201 and his own reply. | - | service test |
| AC19 | BR11 | Given ticket 7 is at version 1, when Rina replies with version 1, then the answer is 201, the ticket is at version 2, and the history of ticket 7 has one new entry with Rina as actor, the time, and the kind "reply", and no text. | ticket detail | service test |
| AC20 | BR11 | Given ticket 7 is at version 2, when Rina replies with version 1, then the answer is 409 `STALE_VERSION` and no reply exists. | ticket detail | service test |
| AC21 | BR11 | Given Rina sends a reply without `version`, then the answer is 422 and no reply exists. | - | route test |
| AC22 | BR12 | Given Rina posts a reply with `foto.png` and `virus.pdf`, then the answer is a refusal with a reason on `virus.pdf`, no reply and no attachment row exist, and no file of this post is put in storage (the content check runs before any put). | ticket detail | service test (TK-05) |
| AC23 | BR13 | Given Rina posts a reply with `scan.pdf`, `foto.jpg`, and `foto.png`, then the answer is 201 and each file downloads with the same bytes as the original (TK-04). A post with `log.txt` is accepted too. | ticket detail | service test + QA black box (TK-04) |
| AC24 | BR13 | Given Rina posts `virus.pdf` (bytes of an `.exe`), or a GIF file, or a DOCX file, then each file is refused with a reason, and the post is not stored. | ticket detail | service test (TK-05) |
| AC25 | BR14 | Given Rina posts 3 valid files, then the post is stored. Given she posts 4 valid files, then the answer is a refusal on the number of files, and no reply and no file exist. | ticket detail | route test (TK-05) |
| AC26 | BR15 | Given Rina posts a file of 5,242,880 bytes, then it is accepted. Given she posts a file of 5,242,881 bytes, then the answer is 413 and nothing is stored. | ticket detail | service test (WB-10) |
| AC27 | BR15 | Given Rina posts a file of 0 bytes, then the answer is a refusal with a reason on the file, and nothing is stored. | ticket detail | service test (TK-05) |
| AC28 | BR16 | Given Rina creates a new ticket with the four fields and `foto.png` and `log.txt`, then the answer is 201, and the ticket detail shows two attachments. | create ticket | route test + QA black box (TK-04) |
| AC29 | BR16 | Given Rina creates a ticket without a file, then the ticket is created as in S2. Given she posts a reply with `foto.png` and no text, then the answer is 422 and nothing is stored. | create ticket, ticket detail | route test |
| AC30 | BR16 | Given Rina edits ticket 7 (S2 edit) and the request carries a file, then the answer is 422 and the ticket does not change. | - | route test |
| AC31 | BR12 | Given Rina creates a ticket with `foto.png` and `virus.pdf`, then the answer is a refusal, no ticket and no attachment row exist, and no file is put in storage (the content check runs before any put). She fixes the form and sends again with a new key: the ticket is created. | create ticket | service test + QA black box |
| AC32 | BR17 | Given Rina posts a valid PNG named `../../etc/passwd.png`, then the file is stored under a random name that has nothing of the original name, and the screen shows the safe name. | ticket detail | service test |
| AC33 | BR18 | Given Rina owns an attachment of ticket 7, when she views or downloads it, then the answer gives access to the bytes of the original file. | ticket detail | route test |
| AC34 | BR18 | Given Dani is a Requester, when he views or downloads the attachment of Rina, by address or by the API, then the answer is 404 with the body of a missing attachment (KM-01). | - | route test |
| AC35 | BR18 | Given Dani asks for ticket 9 (his own) with the attachment id of Rina's file, then the answer is 404. | - | route test |
| AC36 | BR18 | Given ticket 7 of Rina has an attachment and S1 is its assignee, when S1, A1, or Z asks for it, then the answer holds a link. When an IT Staff who is not the assignee asks for it, then the answer is 404. | - | route test |
| AC37 | BR19 | Given Rina owns `foto.png` and `scan.pdf` on ticket 7, when she opens each from the ticket detail, then the API returns a link whose `response-content-disposition` is `inline`, whose `response-content-type` is `image/png` and `application/pdf`, and whose `response-cache-control` is `private, no-store`, and each file shows in the browser. She can save each file as well. | ticket detail, photo viewer (dialog) | service test (spy on the presign helper) + QA black box |
| AC38 | BR20 | Given a stored file, when a person opens the storage address of the file without a valid link or the application, then the access is refused. | - | white box |
| AC39 | BR21 | Given Rina posts a reply with `foto.png` and then views it, when QA reads the application log, then the log has no file content, no reply text, and no link that gives access to the file. | - | white box |
| AC40 | BR22 | Given Rina sends the text `<script>alert(1)</script>` as a reply and a file named `<img src=x onerror=alert(1)>.png`, then the ticket detail shows both as plain text and nothing runs (KM-04). | ticket detail | UI test + QA black box (KM-04) |
| AC41 | BR23 | Given Rina sends more than 100 reply posts in 15 seconds in production, then the global limiter answers 429 from the 101st request. | - | existing limiter tests |
| AC42 | BR24 | Given Rina posts a reply at 2026-12-16 03:00 UTC, then the thread shows 10.00 (Asia/Jakarta, UTC+7). | ticket detail | UI test |
| AC43 | BR25, BR26 | Given ticket 7 is `new` at version 3 and holds a reply of Rina, when Rina deletes the reply with version 3, then the answer is 200, the thread shows "Balasan dihapus" with the time, the text shows nowhere, and the ticket is at version 4. | delete reply (dialog) | service test + QA black box |
| AC44 | BR25, BR26 | Given a reply of Rina has text and `foto.png`, when Rina deletes only the attachment, then the thread shows "Lampiran dihapus" with the time, the text stays, and the file is deleted from the storage once (working storage; a failing storage is AC64). | delete attachment (dialog) | service test (spy on the storage helper) |
| AC45 | BR25 | Given Rina created ticket 7 with `foto.png`, when she deletes that attachment while the ticket is `new`, then the answer is 200 and the detail shows "Lampiran dihapus". | delete attachment (dialog) | service test |
| AC46 | BR26 | Given Rina deleted a reply, when she opens the history of ticket 7, then it shows one entry "deleted" with Rina and the time, and no text. QA reads the log and finds no text of the reply. | ticket detail | service test + white box |
| AC47 | BR27 | Given Dani is a Requester, when he deletes the reply of Rina on ticket 7, then the answer is 404 with the body of a missing item, and the reply stays. | - | route test |
| AC48 | BR25, BR27 | Given a fixture ticket of Rina in each status `resolved`, `closed`, `rejected`, and `cancelled` (ticket 8), each with a reply, when Rina deletes the reply, then each answer is 409 `INVALID_STATUS_TRANSITION` and the reply stays. | - | service test |
| AC49 | BR25 | Given a fixture ticket of Rina in `in_progress` and one in `waiting_requester`, each with a reply, when Rina deletes the reply with the current version, then each answer is 200 and the mark shows. | - | service test |
| AC50 | BR27 | Given Rina deleted a reply and the ticket is at version 4, when she sends the delete again with version 4, then the answer is 200, nothing changes, the version stays 4, and no history row is added (A12). With version 3 the answer is 409 `STALE_VERSION`. | - | service test |
| AC51 | BR28 | Given a reply of Rina holds 2 attachments, when she deletes the reply, then the thread shows "Balasan dihapus", both files are deleted from the storage (two delete calls, with a working storage; a failing storage is AC64), and both show as deleted. | delete reply (dialog) | service test |
| AC52 | BR29 | Given Rina deleted `foto.png`, when she or anyone asks to view or download it, then the answer is 404. | - | route test |
| AC53 | BR11, BR27 | Given ticket 7 is at version 3, when Rina deletes a reply with version 2, then the answer is 409 `STALE_VERSION`, and the reply stays. | delete reply (dialog) | service test |
| AC54 | BR19 | Given Rina owns `foto.jpg` and `log.txt`, when she opens each, then the link for `foto.jpg` is `inline` with `image/jpeg`, and the link for `log.txt` is `attachment` with `text/plain` and the safe file name. The browser saves `log.txt` and does not show it. | ticket detail | service test + QA black box |
| AC55 | BR19 | Given Rina opens a file and gets a link made at 10:00:00, when the link is used at 10:04:59, then S3 serves the file. When it is used at 10:05:01 (301 seconds after the issue), then S3 refuses it. A download that started before 10:05:00 continues. | ticket detail | QA black box with a real S3-type test bucket (white box) |
| AC56 | BR18, BR19 | Given Dani is a Requester, when he asks for a link for the attachment of Rina, by the API or by address, then the answer is 404 with the body of a missing attachment, and no link is made: the presign helper is not called and no log row of BR30 is written. | - | route test (spy on the presign helper) |
| AC57 | BR30 | Given Rina opens `scan.pdf`, when QA reads the log, then it holds one row with Rina, the file, the time, and the expiry, and no link and no signed query string (no `X-Amz-Signature`). | - | service test + white box |
| AC58 | BR19, BR13 | Given a stored file has the content type PNG, when the link is made, then the forced response type is `image/png` and the forced cache control is `private, no-store`, whatever the original name or the declared type was. A TXT file that holds HTML markup is sent as `text/plain` with `attachment`. | - | service test |
| AC59 | BR19, BR29 | Given Rina deleted `foto.png` after she got a link, when the link is used before 5 minutes pass, then S3 answers that the object does not exist, because the object was deleted (BR26). A new link request gives 404. | - | service test + white box |
| AC60 | BR19 | Given Rina owns `foto.png` on ticket 7, when she presses "Buka", then a viewer dialog opens with the name `foto.png` and the image, loaded from the link. The viewer has no address of the file in the page text. | photo viewer (dialog) | UI test + QA black box (real S3-type test bucket) |
| AC61 | BR19 | Given the viewer shows `foto.png`, when Rina presses "Tutup", then the dialog closes, the ticket detail stays as it was, and no request is sent. | photo viewer (dialog) | UI test |
| AC62 | BR18, BR19, BR30 | Given the viewer is open and its link has expired (more than 300 seconds), when the image fails and Rina presses "Coba lagi", then the screen asks for a new link, the image loads, and the log holds a second link row for the file. If the file was deleted meanwhile, the answer is 404 and the viewer closes with a toast. | photo viewer (dialog) | UI test + service test |
| AC63 | BR1, BR27 | Given ticket 7 of Rina holds a reply whose sender is another person (a fixture; S6 adds such replies) with a file, and Rina's own file on the create request, when Rina deletes that reply or that reply's file with the current version, then each answer is 404 with the body of a missing item, nothing changes, the version stays, and no history row is added. Her own items delete as in AC43 and AC45. | - | service test |
| AC64 | BR12, BR26 | Given the storage fails to delete an object (after a lost parallel replay, or after a delete of `foto.png`), when the request ends, then one `storage_cleanup` row holds the key, with no name and no link. When the cleanup run starts with a working storage, then it deletes the object and the row. With a still failing storage the row stays, `attempts` rises, and after 10 attempts the run logs an error and keeps the row. | - | service test (failing then working double) |
| AC65 | BR12 | Given a stable listing: the prefix holds 2,500 old keys with no row, the page size of the test is 1,000 keys, and each job reads at most 2 pages, when the daily sweep starts, then the first job saves a cursor and enqueues the second job, the second job resumes from the cursor, clears it at the end of the listing, and enqueues nothing, and together the two chained jobs check every key once in one cycle. Each key without a row gets one `storage_cleanup` row. If the enqueue of the second job fails after 5 attempts, the job logs an error with the saved cursor. A saved cursor with no running sweep (the lock is free) is resumed by the next 15-minute run, which enqueues the next job from the cursor. Page size and page count are tuning values. A second sweep job that starts while the first holds the lock ends and changes nothing. | - | service test (fake listing, fake queue) |
| AC66 | BR10, BR2 | Given Rina owns tickets 7 and 10 and posted a reply on ticket 7 with key K and the text "tes", when she sends the same key K and the same text on ticket 10, then the answer is 409 `IDEMPOTENCY_CONFLICT`, ticket 10 has no new reply, and the reply of ticket 7 is unchanged. Given Dani sends key K on ticket 7 of Rina, then the answer is 404 and nothing is read by the key. | - | service test |
| AC67 | BR13 | Given Rina posts `laporan.html` (UTF-8 text), `foto.pdf` (bytes of a PNG), `catatan` (text, no extension), a name of only `../` (text), or `scan.PDF` (bytes of a PDF), then the first four are refused with a reason and the post is not stored. `scan.PDF` alone is accepted as PDF, and `a.pdf.txt` (text) is accepted as TXT: only the last extension counts. | ticket detail | service test (TK-05) |
| AC68 | BR31 | Given Rina creates a ticket with `scan.pdf` and S1 replies with `foto.png`, then the rows store Rina and S1 as uploaders. Given the migration runs on a file row without an uploader, then it gets the reply sender, or the ticket requester when `reply_id` is null, and no row stays empty | – | service test + migration test |

## Abuse cases

Uploads, scoped data, deletes, and a repeatable document post are in scope. AB4 and AB5 of the template (a cross-scope read and a double submit) are mandatory. Each row becomes one test (T11).

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Attachment id guessing | Dani tries attachment ids 1, 2, 3 and so on | 404 for each id that is not of an own ticket. No difference between "missing" and "not yours" | BR18 | route test | implemented |
| AB2 | Mismatched pair | Dani sends the number of his own ticket with the attachment id of Rina | 404 | BR18 | route test | implemented |
| AB3 | Type spoof | An `.exe` renamed `.pdf`, a PNG renamed `.pdf`, a script with a `.txt` extension and a NUL byte. A real PNG named `foto.png` with the declared type `application/pdf` | The first three are refused and nothing is stored. The fourth is stored as PNG: the server never reads the declared type | BR13 | service test | implemented |
| AB4 | Oversize and count | A file of 5,242,881 bytes, a fourth file, a body of 100 MB | 413 or a refusal before the data is stored. The body is cut by the route limit | BR14, BR15 | route test | implemented |
| AB5 | Double submit | The same reply post (same key) sent twice or in parallel, with or without files | One reply. Both answers hold it. One set of stored files | BR10 | service test (parallel) | implemented |
| AB6 | Key misuse | The same key with another text or another file set, a key of another person, or a missing key | One replay rule on every path (flow.md → Replay rule): same hash and ticket gives 200, otherwise 409 `IDEMPOTENCY_CONFLICT`, with the losing request's objects deleted. A key of another person gives an own new reply. A missing key gives 422 | BR10 | service test | implemented |
| AB7 | Stored script | HTML or script in a reply text or in a file name | Shown as text in the thread and in any file name header | BR22 | UI test + QA black box | implemented |
| AB8 | Header and path injection | A file name with CR or LF, a quote, or `../` | The stored name is random. A header holds a safe name. No header split | BR17, BR19 | service test | implemented |
| AB9 | Tampered authority fields | A reply or delete request carries `sender_id`, `status`, `created_at`, or a ticket number in the body | 422. The server sets them | BR6 | route test | implemented |
| AB10 | Missing key or wrong scope | IT Admin, IT Staff, or Z deletes a reply or a file. Eka deletes one on the ticket of Rina. An IT Staff who is not the assignee replies or views a file | 403 on the delete without `ticket:reply-own`. 404 for Eka, and on the reply and the view. No change | BR1, BR18 | route test | implemented |
| AB11 | Wrong state | A reply on a `resolved`, `closed`, `rejected`, or `cancelled` ticket. A delete in one of these statuses | 409. No change | BR4, BR25 | service test | implemented |
| AB12 | Partial failure | The storage fails after one file, or the database fails after the files reach the storage | No reply row, no ticket row, and no attachment row. No row points to the orphan object, so it cannot be opened. The orphan object is deleted at once. If that delete fails, one `storage_cleanup` row holds its key, and the scheduler removes it. A crash before the transaction leaves an object that the daily sweep finds | BR12 | service test with a failing double | implemented |
| AB13 | Upload cut | The network drops or the 60-second timeout ends the upload | No reply row and no attachment row. A cut during the receive puts nothing in storage. A timeout after the objects were put follows AB12: the objects are deleted at once, or the cleanup job or the sweep removes them later. The form keeps its content (TK-06) | BR12 | QA black box + service test | implemented |
| AB14 | Upload flood | One Requester sends 100 posts of 3 files of 5,242,880 bytes in 15 seconds (1,572,864,000 bytes) | The global limiter answers 429 above 100 requests. The byte cost has no other limit (A3, accepted risk) | BR23 | existing limiter tests | accepted (A3) |
| AB15 | Malicious file | A PDF with active content, or a file with malware, opened in the browser viewer | No scan in S3 (A2, accepted risk). The type check, the right to read, the forced response type, and the S3 origin of the file limit the harm | BR13, BR19 | not tested | accepted (A2) |
| AB16 | Access after key loss | A person that lost the Requester key asks for an old reply or file, or deletes one | 403. The data stays | BR1 | service test | implemented |
| AB17 | Log leak | A reply text, a file content, or a file link appears in a log line | No log line holds any of them | BR21 | white box | implemented |
| AB18 | Delete to hide evidence | A Requester posts a reply or a file, IT reads it (from S5 and S6), and the Requester deletes it | The content is gone. The mark "Balasan dihapus" and the history entry (who, when) stay for everyone on the ticket | BR26 | service test + QA black box | implemented |
| AB19 | Delete against a view | A link request runs while the delete runs, or a link was issued before the delete | The link transaction locks the ticket row `FOR SHARE` and re-checks the file. A delete that commits first gives 404 and no log row. A link issued first stays valid until the object is erased after the delete commit, then S3 answers 404 (AC59). If the erase fails, the URL works until it expires and the scheduler retries. Accepted residual window: from the delete commit to the object erase (ADR 0014) | BR26, BR29 | service test (parallel) | implemented (residual window accepted) |
| AB20 | Delete of another person's item | Dani deletes a reply or an attachment of Rina by its id | 404, the same body as a missing item. Nothing changes | BR27 | route test | implemented |
| AB21 | Storage delete fails | The mark is set and the storage delete call fails | The answer is 200. The item shows as deleted and gives 404. The failure is logged with the key, and a cleanup removes the object later (A14) | BR26, BR29 | service test with a failing double | implemented |
| AB22 | Replay of a delete after a re-post | Rina deletes a reply, posts a new one, and replays the old delete | No effect on the new reply. The old reply stays deleted (A12) | BR27 | service test | implemented |
| AB23 | Link sharing | Rina sends her link to Dani or to someone outside within the 5 minutes | The link works until it expires (a bearer token, AWS source). Accepted risk: the window is short, and each issue is logged (BR30). The link needs a new check of the right after it expires | BR19, BR30 | QA black box | accepted (Q4b) |
| AB24 | Link without a check | A request for a link for a file that Dani may not read, or for a deleted file | 404. No link is made. No log row | BR18, BR29 | route test | implemented |
| AB25 | Inline script in a file | A PDF or a TXT with a script is opened in the browser | The type is forced from the content. TXT is `attachment` only. The file comes from the S3 address, not the app address, so it cannot reach the app session. PDF stays an accepted risk with A2 | BR19, BR13 | QA black box | accepted (A2) |
| AB26 | Delete of an item of another sender | Rina deletes a reply, or a file of a reply, that another sender wrote on her own ticket (an IT reply from S6) | 404, the same body as a missing item. Nothing changes | BR1, BR27 | service test (fixture reply) | implemented |
| AB27 | Replay across tickets | Rina reuses the key and body of a reply on ticket 7 for ticket 10, or sends the key on a ticket of another person | 409 `IDEMPOTENCY_CONFLICT` for her own other ticket, 404 for another person's ticket. The first reply is never returned for another ticket, and no reply or object is created | BR10, BR2 | service test | implemented |

## SOP decisions

Written by `ARC`, 2026-12-16. The open items of discovery are answered here. D1 to D4 are answered (`Clarifications`).

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Storage location (D8, Q1) | One private S3-type bucket, one helper `src/lib/s3.ts`, random keys under `ticket-attachments/`, configuration by `S3_*` variables. The bucket needs no public access | S19, S04, A08 | ADR 0014 |
| Delivery path (Q4b) | The API checks the right to read and returns a presigned GET. It never carries the bytes. Lifetime `S3_PRESIGNED_TTL_SEC`, default 300, range 60 to 600. The response type and the disposition come from the stored kind. PNG, JPG, and PDF are `inline`; TXT is `attachment` | S05, S19, S26 | ADR 0014, [flow.md](flow.md) → Link |
| Link verb and record | `POST .../links` creates a row in `ticket_attachment_links` before the link is made. The row holds no URL. The activity log line is extra and can be pruned | S02, S03, S17 | [api.md](api.md), [data.md](data.md) |
| File type check | The kind comes from the content: signature for PDF, JPEG, PNG; UTF-8 without a NUL byte for TXT. The stored enum `TicketAttachmentKind` drives the response. WebP is not a kind | S19 | ADR 0014, [data.md](data.md) |
| Upload order | Checks, then objects, then one transaction, then cleanup. No storage call inside a transaction. A failure deletes the objects of the request | D03, S19 | [flow.md](flow.md) → Post |
| Multipart contract | Create and reply are `multipart/form-data`. The controller parses the text parts with the strict shared schema. Create changes from JSON: a breaking change that the S3 plan applies to its S2 callers. Edit stays JSON | H02, H06, H07 | [api.md](api.md) → Contract changes |
| Body limit and timeout | 16 MiB on the two upload routes, 32 KiB on the deletes, 1 KiB on the link. The timeout stays at 60 seconds | S06, S22 | [api.md](api.md) → Limits |
| Delete strategy (Q5) | Never delete a row. A delete erases the content and keeps a mark (a tombstone). It is not a D11 soft delete: no trash, no restore, no archive. `ticket_attachment_links` is append only | D11, S17 | [data.md](data.md) → Delete strategy |
| Object removal and cleanup (A14) | The object is deleted after the commit. A failed delete, and an orphan upload, add a `storage_cleanup` row. A Job Scheduler retries those rows every 15 minutes. A daily sweep finds objects with no row | J02, J03, J09, C05 | [flow.md](flow.md) → Cleanup job |
| Bucket versioning | Off, so a delete removes the content | S19 | ADR 0014 |
| Write shape | The S2 shape: one transaction, the ticket row locked, then the checks in the fixed order, then the write with `version + 1` and one history row | D12, D14, D03 | [flow.md](flow.md) → Order of checks |
| Which 409 wins | `STALE_VERSION` before `INVALID_STATUS_TRANSITION`, as in S2. A refused file (422) comes after both | D12 | [flow.md](flow.md) |
| Repeated delete (A12) | After the version and the validator pass, an item that is already deleted answers 200 with no write | D12 | [flow.md](flow.md) → Delete |
| Validator rows | `reply` (from `new`) and `remove` (from `new`, `in_progress`, `waiting_requester`). `allowed_actions` gains `reply` and `remove`. Each reply and file carries `removable` | D12, FA01 | [flow.md](flow.md) → Validator |
| History (A9) | Three change types: `replied`, `reply_deleted`, `attachment_deleted`. A row holds ids and counts, never a text or a name | S17, D03, S03 | [flow.md](flow.md) → History rows |
| Idempotency (BR10) | The reply row holds the key and the hash, unique with the sender. The hash covers the text and the file list. The helper moves to `src/lib/idempotency.ts` at this second use | S11, T08, D13, A08 | [flow.md](flow.md) → Idempotency |
| Ownership scope | A Requester reads and writes own tickets only. On a route that names an item, every 404 cause gives one body, the code of the item | S05, S09 | [flow.md](flow.md) → Access |
| Route gate | The S2 Requester gate on every route. No new permission key | S01, S20, BR1 | [flow.md](flow.md) → Access |
| Authority fields | The sender, the sender label, the ticket, the time, and the version are server values. The sender label is stored as a label of the moment, never read for access | S10 | [data.md](data.md) → Enums |
| Thread pagination (A7) | `page`, `take` (max 100, default 20), order `version` ascending, `PaginatedResponse`, no `sortBy`. The files of the page come in one more query | D10, D05, D09, FD04 | [api.md](api.md) → Query |
| Create files on the detail | The detail answer adds `attachments` (at most 3). No own read | D10, S22 | [api.md](api.md) |
| Rate limit (A3) | No new rule. No S3 route skips the global limiter. The byte cost is an accepted risk | S15 | [api.md](api.md) → Rate limit |
| Plain text (BR22) | The API stores and returns text and names as typed, with the cleaning of data.md. The web renders them as text | BR22 | [ui.md](ui.md) |
| Shared code | Sub-feature `reply` under `ticket`. File steps shared by `ticket` and `reply` live in an `internal/*.shared.ts` file. Storage and idempotency helpers live in `src/lib/` | A01, A02, A03, A08 | [flow.md](flow.md) → Jobs and cross-module calls |
| Contract compatibility | One breaking change (create is multipart). Everything else is additive: enum values, the `attachments` field, and new endpoints | H06 | [api.md](api.md) → Contract changes |
| Decision record | `docs/architecture/0014-attachment-storage-and-delivery.md` holds the storage and delivery pattern that S6 reuses | – | ADR 0014 |

## Delta to module-level docs

Slices S3 and S5 run at the same time. This feature writes only inside `docs/modules/ticket/reply/` and `docs/architecture/0014-*`. The `ARC` records step applies each change below after both slices merge. Each row names the file, the section, and the exact change.

| File | Section | Change |
|---|---|---|
| `docs/prd/README.md` | Delivery slices, row S3 | Set the status to `designed` and `Next: ARC` when the DESIGN review closes (`feature-design` step 7) |
| `docs/modules/ticket/ui.md` | Screens | In the rows "create ticket" and "ticket detail", add the actions of [reply/ui.md](ui.md) → Screens. Add the rows "delete reply (dialog)" and "delete attachment (dialog)" |
| `docs/modules/ticket/ui.md` | Elements → Create ticket | Add the rows Lampiran, Pilih File, Keluarkan, and File message. Replace the row Buat Tiket by the changed row of [reply/ui.md](ui.md). Say that the request is multipart |
| `docs/modules/ticket/ui.md` | Elements → Ticket detail | Add the section navigation, the Lampiran subsection, the Balasan section, and the composer. Change the wireframe. Change the sentence "The page has no primary action": the page has one, "Balas" |
| `docs/modules/ticket/ui.md` | Permission matrix | Add the rows of [reply/ui.md](ui.md) → Permission matrix |
| `docs/modules/ticket/ui.md` | List loading mode, List state in the URL, Forms, States | Add the rows of [reply/ui.md](ui.md) for the Balasan section (`reply_page`, the reply, delete, and open forms, the states) |
| `docs/modules/ticket/ui.md` | Forms → create ticket | Add `files` to the fields. Add the file error messages |
| `docs/modules/ticket/api.md` | Endpoints | Change the row `POST /api/app/tickets`: multipart, body limit 16 MiB, `files` part, error 502. Add a pointer to [reply/api.md](api.md) for the five new endpoints. Add `attachments` to the detail answer and the values `reply` and `remove` to `allowed_actions` |
| `docs/modules/ticket/api.md` | Request and answer shapes, Error codes, Contract changes | Change the create request to multipart and add the part `files`. Change the 413 row: 32 KiB stays on `PATCH` and cancel, 16 MiB on create. Add the contract rows of [reply/api.md](api.md) → Contract changes |
| `docs/modules/ticket/data.md` | Models, Enums, Delete strategy, Reference check | Add a pointer to [reply/data.md](data.md) for the three models and the two enums. Add the three values to `TicketChangeType` and change "Why `TicketChangeType` has three values". Add the new tables to the L137 sentence about `resetDatabase()` |
| `docs/modules/ticket/flow.md` | Validator, Access gate step 4, Create, Idempotency, History rows | Add the rows `reply` and `remove` to the S2 rows. Change step 4: the limit is per route. Add the file steps to Create (see [reply/flow.md](flow.md) → Post). Change the hash: it adds the file list. Add the three history rows. Change "Reuse": the helper is in `src/lib/idempotency.ts` |
| `docs/modules/ticket/README.md` | Status, Non-goals, Forward notes, SOP decisions | Replace "Attachments and replies (S3)" by a link to [reply/README.md](README.md). Change the SOP row "Body limit" (32 KiB stays on `PATCH` and cancel) and the row "Shared code" (the idempotency helper moved to `src/lib/`). Add the new change types to the SOP row "History table" |
| `docs/modules/README.md` | Table, row `ticket` | Add "replies and attachments (slice S3)" to the purpose |
| `docs/product-context.md` | Domain Vocabulary | Add "Reply (Balasan)": a text that the Requester adds to a ticket, with the sender and the time. Add "Attachment (Lampiran)": a PDF, JPG, PNG, or TXT file of at most 5 MB on a ticket or a reply. Add the marks "Balasan dihapus" and "Lampiran dihapus". A delete is not a status (A15) |
| `docs/product-context.md` | Implementation Status | Add "replies and attachments" to the Version 1 target domains, until the code lands |
| `docs/prd/README.md` and the S5 plan | Contract lock order | Contract lock order: S3 locks first. S5 rebases on the S3 contract before its own lock, because both change `TICKET_ACTIONS`, `TICKET_CHANGE_TYPE`, and `ticket.schema.ts` (orchestrator decision 2026-12-16) |
| `docs/prd/README.md` | Delivery slices, decisions list | Mark D8 decided: private S3-type storage (Q1, ADR 0014) |
| `docs/architecture/README.md` | Index | Add the row for ADR 0014, `0014-attachment-storage-and-delivery.md`, status Proposed |
| `apps/api/docs/DATABASE.md` | ERD | Add the three tables when the migration lands (the records step of the S3 plan) |
| `apps/api/.env.example` | Variables | Add the five `S3_*` variables and `S3_PRESIGNED_TTL_SEC`. This file belongs to the BE plan task, not to the records step |


## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; FRM-IT-03 §XI no. 12 and 13; `docs/prd/README.md` S3 |
| C2 | Actors, permissions, scope | Clear | Requester only in S3: user Q2 and S2 Q2. IT replies in S6: Forward notes. BR1, BR2, BR18 |
| C3 | Scope and non-goals | Clear | `Scope`, `Non-goals`, `Forward notes`; user Q2 to Q5 |
| C4 | Rules and examples | Clear | BR1 to BR31 each have an example in AC1 to AC68. The open details are ASSUMPTION rows A1 to A16 |
| C5 | Data, lifecycle, delete strategy | Clear | Storage: user Q1. Delete with a mark and removed content: user Q5 (BR25 to BR29). No edit: A11. Retention: A5 |
| C6 | States and transitions | Clear | Reply from `new` only (BR4), no status effect (BR5). Delete from `new`, `in_progress`, `waiting_requester` (BR25). T10 and T13 are S6 |
| C7 | UX flow and list mode | Clear | List mode: A7 (paged, 20). Viewer: user Q4b (PNG, JPG, PDF inline; TXT download). Screens come in `ui.md` after Ready |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB27. Open risks are accepted in A2 and A3 |
| C9 | Integrations and background work | Clear | Design: ADR 0014 and [flow.md](flow.md) → Cleanup job. Storage kind: user Q1. The storage config does not exist yet (weak point 1). Delivery path: user Q4b (presigned link of about 5 minutes after the check, BR19, BR30). The storage config itself is a design and ops item for `ARC`. Cleanup of a failed object delete: A14 |
| C10 | Non-functional, privacy, compliance | Clear | Limits: BR14, BR15, A1. Encryption at rest is default in S3 (AWS source). Retention: A5. Password warning: A6. Personal data: UU 27/2022 (secondary source), Q5 |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected. The create contract change: Deviations (user Q3) |
| C12 | Terminology | Clear | New terms "Reply (Balasan)" and "Attachment (Lampiran)" and the marks "Balasan dihapus" and "Lampiran dihapus" (A15, user Q5 for the marks) |
| C13 | Completion signal | Clear | AC1 to AC68 are the signal. Each is a test or a QA black box or white box case |

## Clarifications

### Session 2026-12-16

Round 1 (user answers, relayed by the coordinator):

- Q1 (D8, where the attachments are stored) → A: option 1, private S3-type object storage. The storage config does not exist yet (weak point 1, a design and ops item). (user) Applied to BR20, C9, `Codebase findings`.
- Q2 (who replies in S3) → A: option 1, only the Requester, as S2 Q2. IT replies come later: the orchestrator assigns them to S6, which depends on S3 and S5. S5 runs in parallel and cannot use the S3 tables. (user) Applied to BR1, `Actors and permissions`, `Forward notes`, weak point 2.
- Q3 (create with several files and one is refused) → A: option 1, the ticket is not created at all. The text and the files are refused together, and the Requester fixes and sends again (FRM §XIV multipart, §XV one transaction, TK-05). This changes the S2 locked create contract (JSON to multipart, the 32 KiB limit). It is recorded as a deviation from the S2 contract that the S3 contract lock makes (`ARC`, ADR 0013 consequences), not as an S2 edit. (user) Applied to BR12, BR16, BR23, AC28, AC31, `Deviations`, weak point 5.
- Q4 (how a Requester opens an attachment) → A: "Bisa langsung view dan unduh". Files can be viewed in the browser and downloaded. (user) Applied to BR19, `Deviations`, weak point 3.
- Q4 follow-up (the path: the API streams the file, or a temporary link) → A: "Kita kan menggunakan s3 coba discovery terkait best practice". The user asks for research. The research is in `Codebase findings` → Practice. The recommendation is the new question Q4b (below). (user)
- Q4b (how the app shows and downloads a private S3 file) → A: option 1. The server checks the right to read, then returns a presigned S3 link valid for about 5 minutes. PNG, JPG, and PDF open inline in the browser. TXT downloads only (`attachment`). Each issued link is logged (who, which file, when) without the link. The response type is forced from the detected content. (user) Applied to BR19, BR30, AC37, AC54 to AC59, AB23 to AB25, `Deviations`, C7, C9, C13, weak point 3.
- Q5 (edit or delete of a reply or an attachment) → A: the Requester may delete own replies and own attachments while the ticket is not `resolved`, `closed`, `rejected`, or `cancelled`. Everyone on the ticket sees the mark "Balasan dihapus" (the file equivalent: "Lampiran dihapus") with its time. The content is removed from storage (option 1 of the follow-up). (user) Applied to BR7, BR25 to BR29, AC43 to AC53, AB18 to AB22, `Deviations`, weak points 14 and 15.

Answers of S5 (relayed by the orchestrator, 2026-12-16): an `is_system` account gets a person row at its login. S1 Q14 is superseded for `is_system`, and the orchestrator amends S1. This does not change S3: only the Requester replies in S3, and an `is_system` account without a Ticketing key still gets 403 (BR1).

Design choices (user answers, relayed by the coordinator, 2026-12-16):

- D1 (how a file opens on the ticket detail) → A: option 2, not the default. A PNG or JPG file opens in a viewer dialog inside the app. A PDF file opens in a new browser tab. A TXT file downloads. Applied to `ui.md` (the photo viewer), `flow.md` (Link, Web flow), ADR 0014 (CORS row), AC37, AC60 to AC62.
- D2 (a failed object delete) → A: default. A Job Scheduler retries every 15 minutes. Applied to `flow.md` → Cleanup job, ADR 0014 decision 7.
- D3 (bucket versioning) → A: default. Versioning is off, so a deleted file is gone. Applied to ADR 0014 (bucket requirements).
- D4 (upload timeout) → A: default. The 60 second timeout stays on every route. Applied to `api.md` → Limits.

ASSUMPTION rows (the start bundle shows them). A1 to A15 close the round-2 candidates of the first draft. A16 comes from Q4b:

- ASSUMPTION A1 ("5 MB"): 5 MB means 5 MiB = 5 × 1,048,576 = 5,242,880 bytes. A file of 5,242,881 bytes gives 413. Source: [Guessing]; the skill uses MiB (`file-upload` SKILL.md §2). The other reading is 5,000,000 bytes.
- ASSUMPTION A2 (virus scan): S3 has no scan. The checks are the type from content, the size, and the count. Reason: FRM §XV asks for no scan, and a scan adds a service. The user now allows a view in the browser, so a malicious PDF reaches the viewer (AB15). Source: FRM-IT-03 §XV; OWASP File Upload recommends a scan; ClamAV, <https://docs.clamav.net/manual/Usage/Scanning.html>. A scan is a later item.
- ASSUMPTION A3 (upload cost): the global limiter and the route body limit only, as S2 Q9. No quota per person or per ticket. Source: S2 Q9 (user); `apps/api/src/app.ts:78-90`. The cost per identity is in weak point 7.
- ASSUMPTION A4 (version on a reply): a reply and a delete carry the ticket `version`, raise it by 1, and write one history row. A reply from a stale tab gets 409 `STALE_VERSION`. The replay check (BR10) runs first, so a retry after a success answers 200. Source: FRM-IT-03 §XV ("Setiap tindakan mengirim version"); ADR 0013 decisions 2 and 3. The other option is a reply without the version, with the status check under the row lock only.
- ASSUMPTION A5 (retention): replies and attachments stay with the ticket as long as the ticket stays (S2 A6). Only a delete by the Requester removes content (BR26). A retention period comes with a later slice. Source: S2 A6; [Guessing] for the later period.
- ASSUMPTION A6 (password warning): the reply form shows the same warning as the description of S2 BR30: do not write a password. Source: FRM-IT-03 §XVII (description); [Guessing] for the reply.
- ASSUMPTION A7 (thread list mode): the thread is paged from the server, 20 rows a page, as the S2 history. Source: S2 D3 (user).
- ASSUMPTION A8 (role label): a reply stores the role label of the sender at the time of posting (in S3 always "Pemohon"). The name stays current (S1 A6). Source: `docs/modules/ticket/data.md` (a history row records what the user saw); [Guessing] for the reply. History: "role label" is the stored sender label (`sender_role`); no access rule reads it (rbac BR1).
- ASSUMPTION A9 (thread and history): the thread shows the replies. The history lists the reply and delete events as entries without the text. They are two views of the same data. Source: BR11; S2 `flow.md` → History rows; [Guessing].
- ASSUMPTION A10 (TXT test): a TXT file is valid when it is UTF-8, holds no NUL byte, and is within the size limit. Source: [Guessing]; the helper of the skill has no TXT case.
- ASSUMPTION A11 (no edit): a reply is not edited. A wrong reply is deleted and posted again. Source: user Q5 (the answer names delete, not edit). The other option is an edit with a mark "diedit".
- ASSUMPTION A12 (repeated delete): a delete of an item that is already deleted, with the current version, answers 200 and changes nothing. The version stays and no history row is written. A stale version still gives 409. Source: S2 A1 (a no-op edit answers 200); [Guessing]. The other option is 404 or 409.
- ASSUMPTION A13 (delete of a reply): a delete of a reply deletes its attachments too. A delete of one attachment leaves the text. Source: [Guessing]; the user named replies and attachments as separate items.
- ASSUMPTION A14 (storage delete fails): the mark is written first. If the storage delete fails, the answer is still 200, the item gives 404 on view, and the failure is logged with the key. A cleanup later removes the object. The mechanism is the `storage_cleanup` inventory and the scheduler (flow.md → Cleanup job). Source: `file-upload` SKILL.md §7 (orphan logged); [Guessing].
- ASSUMPTION A15 (terms): `ARC` adds "Reply (Balasan)", "Attachment (Lampiran)", and the two marks to the vocabulary of `docs/product-context.md` at the design step. Source: [Guessing]. A deletion is not a new status.
- ASSUMPTION A16 (link lifetime): the user chose about 5 minutes (Q4b). The value is 300 seconds, set in the storage config and never left to the Bun default of 24 hours. Source: user Q4b; Bun docs (default 24 hours); AWS Prescriptive Guidance (short lifetimes).

Closed without an assumption: a reply with files and no text. The text is required (BR3, BR16): FRM-IT-03 §VII T10 ("Isi balasan wajib").

## Ready

Ready: 2026-12-16, user (Mikael, SA). The user approved the summary with every ASSUMPTION row.

### SA hand-off (2026-12-16, `SA` Mikael, `feature-design` step 6 part A)

Files: `ui.md` (new) and this README (`Screen` column, status line, `Delta to module-level docs`, this note). Next: `ARC` writes `api.md`, `data.md`, `flow.md`, and `SOP decisions`, and fills the `ARC` cells of `ui.md`. The PRD row of S3 needs `Next: ARC`: the orchestrator writes it (see Delta).

Self-review of part A, run on the files at this commit:

- [x] Every user answer appears. Q1 has no screen. Q2 is in the Permission matrix (a person without a reply key gets 403). Q3 is in the create page (one dropzone, a refused file refuses the ticket). Q4 and Q4b are in "Buka", "Unduh", and the flow note "Open a file". Q5 is in "Hapus", the two delete dialogs, and the marks. A6 and A7 are in the composer and the list mode. Every Clarifications entry still holds.
- [x] No business rule or term is invented. New UI text only: the labels, the dialog questions, and the messages, written with `docs/DESIGN.md` wording. "Balas" is the FRM label (FRM-IT-03 §XVII, status table). "Hapus" follows DS-W01.
- [x] Each AC has a screen or `-`. Each AC stays testable. AC29, AC43 to AC45, AC50, AC51, and AC53 changed their `Screen` value.
- [x] Every screen is in the Screen flow. Every `Elements` row names the data it shows or sends. The Permission matrix has no empty cell.

Open questions for `ARC` (design tasks, not user questions):

1. The Balasan section needs a paged read of the thread. Decide the endpoint and the answer shape, with `total` for the jump to the last page.
2. The Lampiran subsection shows the files of the create request. Decide where the data comes from: the detail answer, or its own read.
3. The `Hapus` controls need a server hint (`removable`), and the composer needs `allowed_actions` to hold `reply`. Decide the shapes.
4. The create request and the reply request are multipart. Decide the part names, the body limit, and the answer codes for a refused file.
5. "Buka" and "Unduh" need a link endpoint. Decide the verb and the log (BR30).
6. The delete dialogs send the `version`. Decide the routes and the answer.

Design choice D1 is answered (Clarifications).

`ARC` reply (2026-12-16, same day): 1. `GET /tickets/:number/replies`, paged, with `total` ([api.md](api.md)). 2. The detail answer adds `attachments`, at most 3 items. 3. `allowed_actions` gains `reply` and `remove`, and each item carries `removable` ([flow.md](flow.md) → Validator). 4. Create and reply are multipart with the part `files`, body limit 16 MiB, refusals 422, 413, and 502 ([api.md](api.md)). 5. `POST .../links` and the table `ticket_attachment_links` ([flow.md](flow.md) → Link). 6. `DELETE` routes with a JSON `version`, answer 200 with the item.

### ARC design note (2026-12-16, `ARC` Mikael, `feature-design` step 6 part B)

Files: `api.md`, `data.md`, `flow.md`, `docs/architecture/0014-attachment-storage-and-delivery.md` (all new), this README (`SOP decisions`, `Delta to module-level docs`, `Open questions`, status), and `ui.md` (the endpoint cells). Next: the DESIGN review by a reviewer of another model family, then `feature-plan`. Design choices D1 to D4 are answered and applied.

Self-review of part B, run on the files at this commit:

- [x] Permission keys, delete strategy, and contract compatibility are decided: no new key; tombstone, never delete a row; one breaking change (create is multipart) and the rest additive.
- [x] The Consumer rule holds. Each endpoint of `api.md` has an `Elements` row in `ui.md` (create and detail rows, thread, composer, Buka and Unduh, the two delete dialogs). Each data name of `ui.md` has a source in `api.md` or `data.md`.
- [x] `SOP decisions` lists each choice with its rule IDs.
- [x] The design part of the `module-documentation` checklist passes: every item has a status; no Zod fields or column types are copied; every row of `Business rules` has an AC; the `Normalization` table and the `Reference check` exist; links resolve; `Abuse cases` rows stay as in discovery.

## Questions (round 2)

None open. The business questions are closed. The design choices for the user are in `Open questions`.

## Open questions

- Ready stop — closed 2026-12-16 (user).
- Storage config — the design is in ADR 0014 (variables, helper, test double). The bucket, the key pair, and the endpoint are an ops task. Owner: ops. Blocks: the build of the storage steps.
- Reverse proxy body limit for 16 MiB on the two upload routes — owner: ops. `TBD <!-- verify with ops -->`. Blocks: production use of uploads.
- Bucket versioning is off (user choice D3). Ops sets it when the bucket is made, and no backup of the prefix may keep deleted files (weak point 15). Blocks: the promise of BR26 in production.
- `Bun.S3Client.presign()` with `inline` and a forced response type — owner: `BE`, proof against a real bucket in the plan (AC37, AC54, AC58, AC60: also the image load without CORS).
- A real S3-type test bucket for AC55 and AC59 — owner: ops and QA.

Design choices D1 to D4: answered and closed 2026-12-16 (Clarifications).

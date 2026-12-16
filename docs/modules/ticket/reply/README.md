# Ticket reply and attachment

Status: discovery draft (2026-12-16, `SA` Mikael, round 1 open, not Ready). Slice S3 of `docs/prd/README.md` → Delivery slices (milestone [`ticket-reply-attachment`](https://github.com/mikaeladityan/ticketing/milestone/3), issue #14)
Feature folder of the module `ticket`. Module docs of S2: [README](../README.md), [ui.md](../ui.md), [api.md](../api.md), [data.md](../data.md), [flow.md](../flow.md). Decision record: `docs/architecture/0013-ticket-change-contract.md`.
Owner modules: backend `apps/api/src/modules/application/ticket/`, contract `packages/shared/src/ticket/`, frontend `apps/web/src/features/ticket/`
Plans: none yet

Rule numbers in this file start at BR1 and AC1. "S1" means `docs/modules/department/README.md`. "S2" means `docs/modules/ticket/README.md`. A reference such as "S2 BR13" names a rule of that file.

## Purpose

A Requester must add information to a ticket after it exists, and must attach a screenshot or a document. Today the S2 ticket has text fields only. Slice S3 adds replies with the identity of the sender, and attachments on create and on reply.

## Problem and impact

- **Problem.** The FRM mockup lets a Requester attach files only when the ticket is created. The Requester cannot send a screenshot that IT asks for later (FRM-IT-03 §XI no. 12). The mockup also stores a reply under the name "Anda", so the reader cannot tell who wrote it (§XI no. 13).
- **Who has it.** The Requester cannot add information or evidence to a ticket. The IT Staff and the IT Admin cannot read evidence from the Requester. They get this ability in S5 and S6.
- **Outcome.**
  1. A Requester posts a reply on an own ticket. The reply shows the sender and the time.
  2. A Requester attaches up to 3 files to a new ticket or to a reply.
  3. Only a person who may read the ticket downloads its attachments.
  4. A double submit of a reply creates one reply.
- **Success signal.** QA cases TK-04, TK-05, KM-01 (the attachment part), and KM-04 (the reply part) of FRM-IT-03 §XXIII pass. PR-02 and PR-06 pass for the Requester part in S3. Their IT part (the IT Staff and the IT Admin read and reply) is tested in S5 and S6.
- **Non-goals.** Replies by the IT Staff or the IT Admin (S5, S6, see Q2). Any status change by a reply: T10 and T13 belong to S6. Request info, solution note, and reopen reply kinds (S6). Internal IT notes (not in any release, FRM-IT-03 §XXV). Bell notification for a reply (S9). Attachments on an edit of the ticket (not in the FRM). Image conversion or preview. Organization isolation between deployments (open decision S09).
- **Affected modules and data.** New reply data and attachment data. The S2 create flow (attachments on create, Q3). The S2 validator (one more row, BR4). The S2 history (BR11). The S2 detail screen (a reply thread). The `@ticketing/shared` contract. The storage location (open decision D8, Q1). `docs/product-context.md` has no term for reply and attachment (C12).

## Codebase findings

CodeGraph: the index of the main checkout is at `main` 5de74ce and has no S1 or S2 file. The findings come from file reads of this worktree at `c27b0bf`. [Certain]

### Exists

- S2 tables `tickets` and `ticket_changes` are in the schema, and the S2 contract is locked at `dc727c2` (`docs/modules/ticket/data.md`; `packages/shared/src/ticket/ticket.schema.ts`). S2 BE and FE are not built.
- The S2 create endpoint is JSON, strict, with a body limit of 32 KiB (`docs/modules/ticket/flow.md` → Access gate step 4; `api.md` → Endpoints). It carries four fields and `idempotency_key`.
- The S2 validator is one pure table with three rows: create, edit, cancel. A later slice adds its row with its endpoint (`docs/architecture/0013-ticket-change-contract.md` decision 1).
- The S2 access chain: `authenticate`, `requirePerm(ticketing:role:requester)`, `requireRole("requester")`, `validate`, then the service scopes by `requester_id` (`flow.md` → Access gate). IT Staff, IT Admin, `is_system`, and a person with two role keys get 403. A foreign or missing ticket gets 404 (S2 BR12, BR13).
- ADR 0013 says: "S3 adds the same two columns to its reply table. The helper moves from the ticket module to `src/lib/` at that second use." (Consequences). The idempotency record is the document row (decision 4).
- The request sanitizer already accepts `multipart/form-data` on POST, PUT, and PATCH (`apps/api/src/middleware/sanitizer.ts:7`).
- `bodyLimit` from `hono/body-limit` is imported in `apps/api/src/middleware/rate.limit.ts:4` and used there for session bodies (`:13`).
- The global limiter allows 100 requests per 15 seconds per identity in production (`apps/api/src/app.ts:78-90`). The global request timeout is 60 seconds (`apps/api/src/app.ts:75`).
- The activity log has the actions CREATE, UPDATE, DELETE, CLEAN, LOGIN, LOGOUT (`apps/api/prisma/schema.prisma:11-30`). Every mutating handler writes it (rule S02).

### Reuse

- `AppError` classes, `sendSuccess`, `GetPagination`, `logActivity`, `validate`, `requirePerm`, `requireRole` (planned in S2), the S2 validator, the S2 history table, and the S2 idempotency pattern (ADR 0013).
- The cross-track skill `.agents/skills/file-upload/SKILL.md` and its references: the order "checks, storage, transaction, cleanup", the random storage key, and the test recipe with `spyOn` on the storage helper (§3, §7, `references/backend.md`).
- Frontend: `apiFetch` with `FormData`, `handleApiFormError`, and the form components of `apps/web/src/components/ui/` (`file-upload` skill §4).

### Affected

- The S2 create endpoint and its locked contract change if attachments are part of the create request (Q3, rule H06).
- The S2 validator, the S2 history change types, and `resetDatabase()` in `apps/api/src/test/setup.ts` (the new tables restrict the ticket, as in S2 data.md → Reference check, L137).
- The blast radius is small: no S2 code is built, so no caller exists yet. [Certain]

### Not found

- Any storage code. `apps/api/src/lib/` has no `s3.ts`, `document-file.ts`, `image.ts`, or `get.file.ts`. `apps/api/src/config/env.ts` and `apps/api/.env.example` hold no storage variable. No S3 package is in `apps/api/package.json`. `.agents/skills/file-upload/references/implementations.md` (Drift) confirms that none of these files exists yet. [Certain]
- Any reply, comment, or attachment table, schema, route, or screen.
- Any virus scan, any retention rule for files, and any `Content-Disposition` helper.
- A magic-byte check for TXT. The helper pattern of the skill detects PDF, PNG, JPEG, and WebP only (`references/backend.md`, library helpers). The FRM allows PDF, JPG, PNG, and TXT. WebP is not in the FRM list, and TXT has no signature. [Certain]

### Practice

- Practice: an upload needs an extension allowlist, a content check that does not trust the declared type, a generated file name, a size limit, storage outside the web root, and a scan when possible. OWASP, "File Upload Cheat Sheet", <https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html> (read 2026-12-16). The FRM matches the first four points (§XV Lampiran). The scan is not in the FRM. [Certain]
- Practice: `attachment` makes the browser download a file; `inline` lets it display the file. A `filename` is untrusted input: strip path parts; `filename*` carries non-ASCII names. MDN, "Content-Disposition", <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Disposition> (read 2026-12-16). The FRM asks for `attachment` (§XV). The skill example uses `inline` (`references/backend.md`, Service download). [Certain]
- Practice: a presigned URL gives time-limited access to a private object to anyone who holds the URL. It uses the credentials of the signer. AWS, "Sharing objects with presigned URLs", <https://docs.aws.amazon.com/AmazonS3/latest/userguide/ShareObjectPreSignedURL.html> (read 2026-12-16). The check of who may read happens when the URL is made, not when it is used. [Certain]
- Practice: `Bun.S3Client` works with AWS S3 and S3-compatible services (R2, MinIO, and others). It needs a bucket, credentials, and an endpoint for a non-AWS service. `presign()` makes no network request. Bun docs, "S3", <https://bun.sh/docs/api/s3> (read 2026-12-16). The repo has no S3 env variable today. [Certain]
- Practice: Hono `bodyLimit` checks `Content-Length` first, and reads the stream when the header is missing. Bun refuses a body above its own default of 128 MiB before Hono runs. Hono docs, "Body Limit Middleware", <https://hono.dev/docs/middleware/builtin/body-limit> (read 2026-12-16). The FRM limit (15 MiB for 3 files) is far below the Bun default. [Certain]
- Practice: ClamAV scans streamed content through `clamd`. Its TCP socket has no authentication and must not face the Internet. A file above the size limit of `clamscan` is skipped and assumed clean. ClamAV docs, "Scanning", <https://docs.clamav.net/manual/Usage/Scanning.html> (read 2026-12-16). A scan adds a service to run. [Certain]
- Practice: a support product keeps a posted comment unchangeable. The agent cannot edit or delete it. A redaction removes sensitive text, needs a permission, and is logged. Zendesk developer docs, "Ticket comments", <https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_comments/> (found through a search result summary; the page was not opened). [Likely]
- Practice: object-level authorization. Check on each request that the caller may read that object. OWASP API Security Top 10 2023, API1, <https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization> (cited in S2). An attachment id is a second object id on top of the ticket number. [Certain]
- Practice: a repeated post needs a key. IETF draft `Idempotency-Key` header, <https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/> (draft 09, cited in S2). The repo rule S11 wins: another payload gives 409 `IDEMPOTENCY_CONFLICT` (S2 A2). [Certain]
- Practice: collect and keep personal data only as far as the purpose needs. UU 27/2022 Pasal 16 ayat (2) and Pasal 43, <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022> (article numbers from a secondary summary, as in S2). A screenshot can show personal data. [Likely]
- Practice: FRM-IT-03 §IV (matrix: "Membalas tiket"), §XI no. 12 and 13, §XIII (`ticket_comments` with `body varchar(2000)`, `ticket_attachments`), §XIV (multipart create, `POST .../comments`, `GET /api/attachments/{id}`, 413), §XV (Lampiran, Keamanan, one transaction), §XVII, §XXIII (TK-04, TK-05, PR-02, PR-06, TP-07, KM-01, KM-04), §XXV, and the SA draft (F-06, NF-04, WB-10, BB-08, BB-23) hold the company rules.
- Practice: the skill `file-upload` holds the repo pattern. Its default numbers (50 MiB, 30 active files, PDF, JPEG, PNG, WebP) are an example for another feature. They do not replace the FRM numbers (`SKILL.md` §2: "example names, No Ticketing reference yet").

### Recommendation (before the answers)

1. Build the reply for the Requester only (Q2), from status `new` only (BR4), with no status effect (BR5).
2. Keep the FRM attachment rules as written: PDF, JPG, PNG, TXT, 3 files, 5 MB, content check, random name, download with `attachment` (BR13 to BR19).
3. Store a post and its files together or not at all (BR12). Use the order of the skill: checks, storage, database transaction, cleanup.
4. Keep every reply and attachment, and add no edit or delete path (BR7, Q5).
5. Wait for the answers to Q1 (storage) before any design. D8 blocks Ready.

### Weak points of the request

1. **D8 has no code behind it, and the infrastructure is not decided.** The tree has no storage helper, no storage env variable, and no S3 package (see Not found). FRM §XXVI no. 15 and the SA draft issue 10 list the storage as open. The FRM names only "lokasi privat" (§XII). Until the user decides, the design cannot name a library, a variable, or a test double. Slice S3 cannot pass Ready (`docs/prd/README.md`: "A slice cannot pass its Ready stop while one of its open decisions is open").
2. **A reply by a Requester has no reader until S5.** S2 Q2 and S2 BR13 give the IT Admin and the IT Staff no read of a ticket before S5 and S6. A reply and an attachment of S3 are written and are read by the Requester only. The point of F-06 ("balasan dengan lampiran dan identitas pengirim" between Requester, IT Staff, and IT Admin) cannot be shown in S3. PR-02 and PR-06 pass fully only after S6. S6 depends on S3 and S5 (`docs/prd/README.md`), so S3 cannot wait for S6.
3. **The FRM and the repo skill disagree on the download.** The FRM says: "Unduhan selalu melewati API dan dikirim dengan Content-Disposition: attachment" (§XV, Lampiran). The skill returns a presigned URL and builds an `inline` header (`references/backend.md`, Service download). A presigned URL checks the right once, when it is made, and then works for anyone who has it until it expires (AWS source above). An `inline` PDF or TXT opens in the browser tab. The FRM text wins over a skill example, but the cost is a heavier API. This is Q4.
4. **The FRM file types do not fit the helper of the skill.** The FRM allows TXT. The helper detects PDF, PNG, JPEG, and WebP. A TXT file has no signature, so "the server reads the content" (§XV) needs another test for TXT, for example valid text with no NUL byte. The rule is a guess (BR13 note). WebP is in the helper and not in the FRM.
5. **The S2 create endpoint is locked as JSON.** The FRM create is multipart (§XIV). The S2 contract at `dc727c2` has a JSON body with a 32 KiB limit. Attachments on create change a locked contract (H06) or need a second step with a half-made ticket. This is Q3. The sanitizer already accepts multipart (`sanitizer.ts:7`).
6. **A skill pattern adds rules that the FRM never asked for.** The skill pattern holds a delete with a reason, an active-file limit of 30, a `title` per file, and `expected_version`. The FRM has no file delete, no per-ticket limit, and no title. Copying the pattern whole would add scope. This is Q5 and round-2 candidate 3.
7. **The global rate limiter does not bound upload cost.** S2 Q9 chose the global limiter for ticket creation (S2 BR31). A reply post can carry 3 files of 5 MiB. At 100 requests per 15 seconds, one identity can send 100 × 3 × 5,242,880 = 1,572,864,000 bytes (about 1.46 GiB) in 15 seconds. Rule S15 and S22 ask for a limit on abuse-prone endpoints (`.agents/skills/backend-dev-flow/references/rules.md`). This does not break S2 Q9: Q9 is about the number of tickets. It is a round-2 candidate.
8. **The 60-second request timeout can cut a slow upload.** `app.ts:75` sets 60 seconds. A request body of 3 × 5,242,880 = 15,728,640 bytes on a line of 1 Mbit/s (125,000 bytes per second) needs 15,728,640 / 125,000 ≈ 126 seconds. The upload fails and the form must keep its content (TK-06 of FRM-IT-03 asks for this on a network cut).
9. **"5 MB" has two readings.** 5 MB is 5,000,000 bytes, or 5 MiB = 5,242,880 bytes. WB-10 tests 5 MB and 5 MB + 1 byte, so the reading matters. The skill uses MiB. ASSUMPTION A1 fixes it.
10. **An attachment is personal data with no retention.** A screenshot can show names and passwords. S2 A6 keeps every ticket and sets retention for later. Files grow without a bound under the S2 rule "no delete". UU 27/2022 asks to delete data when the purpose ends (secondary source). Round-2 candidate.
11. **No virus scan is asked, and none exists.** The FRM checks type and size, not content safety (§XV). The OWASP sheet recommends a scan. A PDF can hold active content. The FRM download with `attachment` lowers the risk. Round-2 candidate.
12. **A reply may force a version conflict.** FRM §XV says every action sends `version`. If a reply carries the version, a Requester who edits the ticket in a second tab makes the reply fail with 409. If it does not, a reply and a cancel race without a check. Round-2 candidate.
13. **The S2 BR30 password warning covers the description only.** A reply text is free text too (FRM §XVII names the description). Round-2 candidate.
14. **The vocabulary lacks the terms.** `docs/product-context.md` has no "Reply (Balasan)" or "Attachment (Lampiran)". C12 stays Partial until the terms are added by the architect step.
15. **No conflict with an S1 or S2 decision, except the points above.** The locked create contract (point 5) and S2 BR13 (point 2) are the two places where S3 touches an S1 or S2 decision. No rule of S1 or S2 needs a change by itself. The S2 "sub kanban" note (S2 Q8) does not restrict replies: FRM §IV lets the Requester reply to an own ticket in `new` and `in_progress`.

## Actors and permissions

S3 adds no permission key (S1 BR11). The gate is the S2 Requester gate (S2 `flow.md` → Access gate). Scope follows S05.

| Actor | Can | Permission key | Scope (S05) | Status |
|---|---|---|---|---|
| Requester | Reply on an own ticket, attach files on create and on reply, download the attachments of an own ticket | `ticketing:role:requester` and the derived role is Requester | own tickets | draft (Q2) |
| IT Staff | Nothing in S3. 403 on every S3 endpoint. Reads and replies from S6 | `ticketing:role:it-staff` | none | draft (Q2) |
| IT Admin | Nothing in S3. 403 on every S3 endpoint. Reads and replies from S5 | `ticketing:role:it-admin` | none in S3 | draft (Q2) |
| `is_system` account without a role key | Nothing in S3 (role IT Admin, S1 BR14). 403 | none (bypass of `requirePerm`) | none | draft |
| Person with the Requester key and the IT Staff key | Role is IT Staff (S1 BR2), so 403 | both keys | none | draft |
| Person that lost the Requester key | 403 on replies and downloads. The data stays (S2 BR27) | none | none | draft |

A system position passes every permission check. Do not use it to show a 403 or a hidden control.

## Scope

In scope:
- A Requester posts a text reply on an own ticket in status `new` (BR1 to BR6).
- Each reply shows the sender, the role, and the time (BR6).
- Attachments on create and on reply, with the FRM limits (BR13 to BR17).
- A download of an attachment with a check of the right to read (BR18, BR19).
- An idempotency key on a reply post (BR10).
- One more row in the status validator, and one history entry for a reply (BR4, BR11).

Out of scope: see Non-goals. Transitions T10 and T13 (S6), assignment (S5), notifications (S9), and any edit or delete of a reply (BR7, Q5).

## Business rules

One rule per row. Status `draft` means that a pending question (Q1 to Q5) or an ASSUMPTION row can change the rule. "A1" is an ASSUMPTION row in `Clarifications` (still empty).

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Only a person whose derived role is Requester posts a reply. IT Staff, IT Admin, an `is_system` account without a key, and a person with two role keys get 403. | S2 BR1, BR13, BR27; FRM-IT-03 §IV (the IT right to reply comes with S5 and S6); Q2 | guard | draft (Q2) |
| BR2 | A Requester replies only on an own ticket. A ticket of another person gives 404, the same answer as a missing ticket. | S2 BR12; rule S05; OWASP API1; FRM NF-02 | service | draft |
| BR3 | A reply has a text of 1 to 2000 characters after trim. The count is that of the shared schema (as in S2 A5). The text is plain text. | FRM-IT-03 §XIII (`body varchar(2000)`), §VII T10 ("Isi balasan wajib"); S2 A5 | shared schema | draft |
| BR4 | In S3 a reply is allowed only while the ticket status is `new`. Any other status gives 409 `INVALID_STATUS_TRANSITION`, also `cancelled` (final, S2 BR21). The rows for `in_progress`, `waiting_requester`, and `resolved` come with S6. | FRM-IT-03 §VII (T10, T13), TP-07; ADR 0013 decision 1; `docs/prd/README.md` S6 | validator | draft |
| BR5 | A reply never changes the ticket status or the priority. The status effects (T10, T13) belong to S6. | `docs/prd/README.md` (S3 has no transition; S6 has T10, T13); FRM §VII | service | draft |
| BR6 | The server sets the sender (the logged-in person), the ticket, and the time. They never come from input. The screen shows the current name of the sender (S1 A6) and the role of the sender. | FRM-IT-03 §XI no. 13; rule S10; S1 A6 | service | draft |
| BR7 | Nobody edits or deletes a reply or an attachment in S3. Each is kept with its ticket. | Q5 (default); S2 BR11, A6; rules S13, S17; Zendesk practice | scope | draft (Q5) |
| BR8 | Every reply is visible to each person who may read the ticket. No reply type is hidden from the Requester. In S3 the readers are the Requester only. | FRM-IT-03 §XXV (no internal IT notes); S2 BR13 | service | draft |
| BR9 | The ticket detail shows the replies in time order, oldest first, with sender, role, time, text, and attachments. | FRM-IT-03 F-06, §XVII; S2 `flow.md` (history order) | service + web | draft |
| BR10 | A reply post carries an `idempotency_key` (UUID) made once per form open. The same key and the same content return the first reply (200), and create no second reply. The key is scoped per person. Another content gives 409 `IDEMPOTENCY_CONFLICT`. A missing key gives 422. The same holds for the create request with files. | Rule S11, T08; ADR 0013 decision 4 and Consequences; S2 BR26, A2 | service + DB constraint | draft |
| BR11 | A reply is an action of the ticket. It appears in the ticket history with the actor and the time. | FRM-IT-03 NF-05 ("semua tindakan"); S2 BR16 | service transaction | draft |
| BR12 | A post (a create or a reply) and its files are stored together or not at all. A refused file stops the whole post. A failure after a file reached the storage leaves no database row and no stored file. | FRM-IT-03 §XV (one transaction), TK-05; `file-upload` SKILL.md §7; Q3 | service transaction | draft (Q3) |
| BR13 | An attachment is a PDF, JPG, PNG, or TXT file. The server decides the type from the content, never from the extension or the declared type. Any other file is refused with a reason. | FRM-IT-03 NF-04, §XV; OWASP File Upload; rule S19 | service | draft |
| BR14 | One post carries at most 3 files. A fourth file is refused. | FRM-IT-03 NF-04, TK-05 | shared schema + service | draft |
| BR15 | A file has 1 byte or more and at most 5 MB (A1: 5 MiB = 5,242,880 bytes). A larger file gives 413. An empty file is refused. | FRM-IT-03 NF-04, WB-10, §XIV (413); A1 | service + body limit | draft |
| BR16 | Attachments are optional on create and on reply. A reply with files still needs its text (BR3). The ticket edit of S2 carries no file. | FRM-IT-03 F-03, §XI no. 12, §XVII; S2 BR28 | shared schema | draft |
| BR17 | The storage name is random. The original name is data only: it is cut to 255 characters, shown as text, and never used as a path. | FRM-IT-03 §XV; rule S19; MDN | service | draft |
| BR18 | A download needs the right to read the ticket. A person without it, or an attachment that is not of that ticket, gives 404, the same answer as a missing attachment. In S3 only the Requester of the ticket reads. The IT roles get 403 until S5 and S6. | FRM-IT-03 KM-01, NF-02, §XIV (`GET /api/attachments/{id}`); S2 BR12, BR13; rule S05; OWASP API1 | service | draft (Q4) |
| BR19 | A file is sent for download only. It is never shown inside the page. The header is `Content-Disposition: attachment` with a safe file name. | FRM-IT-03 §XV (Lampiran); MDN | route | draft (Q4) |
| BR20 | Stored files are private. No public address exists for a stored file. | FRM-IT-03 §XII ("lokasi privat"); rule S19 | storage config | draft (Q1) |
| BR21 | A log line never holds the content of a file or the text of a reply. | FRM-IT-03 §XV (Keamanan); rule S03 | logger | draft |
| BR22 | The text of a reply and the name of a file show as text. A tag or a script never runs. | FRM-IT-03 NF-03, KM-04; S2 BR10; OWASP XSS Cheat Sheet (cited in S2) | web + shared schema | draft |
| BR23 | The reply and the attachment routes use the same S2 Requester gate and the global rate limiter. Round-2 candidate 3 asks for an upload limit. | S2 BR31; `apps/api/src/app.ts:78-90` | middleware | draft |
| BR24 | Times are stored in UTC and shown in Asia/Jakarta. | FRM-IT-03 §XIII; S2 BR18 | web + DB | draft |

## Acceptance criteria

QA scope: black box AC1 to AC39, white box BR1 to BR24 (QA report in `docs/qa/`).

The `Screen` column uses the screen names of S2 `ui.md` → Screens: ticket detail, create ticket. A `-` means that no screen is involved. The reply form is a part of ticket detail. Its layout comes with `ui.md`.

Example persons as in S2: Rina and Dani (Requester), Gita (Requester, no department), S1 (IT Staff), A1 (IT Admin), Z (`is_system`, no role key), Eka (keys Requester and IT Staff). Ticket 7 is a `new` ticket of Rina at version 1. Ticket 8 is a `cancelled` ticket of Rina. Ticket 9 is a `new` ticket of Dani. Test files: `foto.png` (a valid PNG of 200,000 bytes), `scan.pdf` (a valid PDF), `foto.jpg` (a valid JPEG), `log.txt` (valid UTF-8 text), `virus.pdf` (the bytes of an `.exe` file renamed to `.pdf`).

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1, BR3, BR5, BR6 | Given Rina is a Requester, when she replies on ticket 7 with a new key and the text "Sudah saya restart, printer tetap mati", then the answer is 201, the reply holds the text, Rina as sender, and the role Pemohon, and the ticket status stays `new`. | ticket detail | route test + QA black box |
| AC2 | BR1 | Given A1 (IT Admin), S1 (IT Staff), Eka (Requester and IT Staff keys), or Z (`is_system`) is logged in, when the person replies on ticket 7, then the answer is 403 and no reply exists. | - | route test |
| AC3 | BR1 | Given no session, when a request posts a reply, then the answer is 401. | - | route test |
| AC4 | BR2 | Given Dani is a Requester, when he replies on ticket 7 (a ticket of Rina), then the answer is 404 with the body of a missing ticket, and no reply exists. | - | route test (KM-01) |
| AC5 | BR3 | Given Rina sends a text of 2000 "a", then the reply is stored. With a text of 2000 "a" followed by 2 spaces (2002 characters), the reply is stored too: the count is after trim (2000). | ticket detail | service test |
| AC6 | BR3 | Given Rina sends a text of 2001 "a", an empty text, or a text of only spaces, then the answer is 422 with a message on the text, and no reply exists. | ticket detail | route test |
| AC7 | BR4 | Given ticket 8 is `cancelled`, when Rina replies on it, then the answer is 409 `INVALID_STATUS_TRANSITION` and no reply exists. | ticket detail | route test (TP-07) |
| AC8 | BR4 | Given a fixture ticket of Rina in each status `in_progress`, `waiting_requester`, `resolved`, `closed`, and `rejected`, when Rina replies on each, then each answer is 409 `INVALID_STATUS_TRANSITION` and no reply exists. | - | service test |
| AC9 | BR5 | Given ticket 7 is `new` with an empty priority, when Rina has posted a reply, then the status is still `new` and the priority is still empty. | ticket detail | service test |
| AC10 | BR6 | Given Rina sends a reply request that also holds `sender_id`, `role`, `created_at`, or `status`, then the answer is 422 and no reply exists. | - | route test |
| AC11 | BR7 | Given Rina owns a reply and an attachment on ticket 7, when she sends a PATCH or a DELETE request for the reply or the attachment, then the answer is 404 (no route exists) and nothing changes. | - | route test |
| AC12 | BR8 | Given Rina posted two replies on ticket 7, when she opens the ticket, then both replies show with the name and the role of the sender. | ticket detail | QA black box (PR-02, Requester part) |
| AC13 | BR9 | Given Rina posts the reply "pertama" and then the reply "kedua" on ticket 7, when she opens the ticket, then "pertama" shows above "kedua". | ticket detail | service test |
| AC14 | BR10 | Given Rina posted a reply with key K, when she sends the same request with key K again, then the answer is 200 with the first reply, and only one reply exists. | - | service test (T08) |
| AC15 | BR10 | Given Rina posted a reply with key K, when she sends key K with another text, then the answer is 409 `IDEMPOTENCY_CONFLICT` and the count of replies is unchanged. | - | service test |
| AC16 | BR10 | Given Rina sends a reply without `idempotency_key`, then the answer is 422 and no reply exists. | - | route test |
| AC17 | BR10 | Given Rina posted a reply with key K, when Dani posts a reply on ticket 9 with the same key K, then Dani gets 201 and his own reply. | - | service test |
| AC18 | BR11 | Given Rina posted a reply on ticket 7, when she opens the history of ticket 7, then it shows one entry for the reply with Rina as actor and the time. | ticket detail | service test |
| AC19 | BR12 | Given Rina posts a reply with `foto.png` and `virus.pdf`, then the answer is a refusal with a reason on `virus.pdf`, no reply exists, and no file of this post is stored. | ticket detail | service test (TK-05) |
| AC20 | BR13 | Given Rina posts a reply with `scan.pdf`, `foto.jpg`, and `foto.png`, then the answer is 201 and each file downloads with the same bytes as the original (TK-04). A post with `log.txt` is accepted too. | ticket detail | service test + QA black box (TK-04) |
| AC21 | BR13 | Given Rina posts `virus.pdf` (bytes of an `.exe`), or a GIF file, or a DOCX file, then each file is refused with a reason, and the post is not stored. | ticket detail | service test (TK-05) |
| AC22 | BR14 | Given Rina posts 3 valid files, then the post is stored. Given she posts 4 valid files, then the answer is a refusal on the number of files, and no reply and no file exist. | ticket detail | route test (TK-05) |
| AC23 | BR15 | Given Rina posts a file of 5,242,880 bytes, then it is accepted. Given she posts a file of 5,242,881 bytes, then the answer is 413 and nothing is stored. | ticket detail | service test (WB-10) |
| AC24 | BR15 | Given Rina posts a file of 0 bytes, then the answer is a refusal with a reason on the file, and nothing is stored. | ticket detail | service test (TK-05) |
| AC25 | BR16 | Given Rina creates a new ticket with the four fields and `foto.png` and `log.txt`, then the answer is 201, and the ticket detail shows two attachments. | create ticket | route test + QA black box (TK-04) |
| AC26 | BR16 | Given Rina creates a ticket without a file, then the ticket is created as in S2. Given she posts a reply with `foto.png` and no text, then the answer is 422 and nothing is stored. | create ticket | route test |
| AC27 | BR16 | Given Rina edits ticket 7 (S2 edit) and the request carries a file, then the answer is 422 and the ticket does not change. | - | route test |
| AC28 | BR12 | Given Rina creates a ticket with `foto.png` and `virus.pdf`, then the answer is a refusal, no ticket exists, and no file is stored (Q3 default). | create ticket | service test |
| AC29 | BR17 | Given Rina posts a valid PNG named `../../etc/passwd.png`, then the file is stored under a random name that has nothing of the original name, and the download shows the safe name. | ticket detail | service test |
| AC30 | BR18 | Given Rina owns the attachment of ticket 7, when she downloads it, then the answer holds the bytes of the original file. | ticket detail | route test |
| AC31 | BR18 | Given Dani is a Requester, when he downloads the attachment of Rina by its address or by the API, then the answer is 404 with the body of a missing attachment (KM-01). | - | route test |
| AC32 | BR18 | Given Dani asks for ticket 9 (his own) with the attachment id of Rina's file, then the answer is 404. | - | route test |
| AC33 | BR18 | Given A1, S1, or Z asks for any attachment in S3, then the answer is 403. | - | route test |
| AC34 | BR19 | Given Rina downloads `scan.pdf`, then the response header is `Content-Disposition: attachment` with the file name, and the browser saves the file. | ticket detail | route test |
| AC35 | BR21 | Given Rina posts a reply with `foto.png`, when QA reads the application log of that request, then the log has no file content and no reply text. | - | white box |
| AC36 | BR22 | Given Rina sends the text `<script>alert(1)</script>` as a reply and a file named `<img src=x onerror=alert(1)>.png`, then the ticket detail shows both as plain text and nothing runs (KM-04). | ticket detail | UI test + QA black box (KM-04) |
| AC37 | BR20 | Given a stored file, when a person opens the storage address of the file without the application, then the access is refused. | - | white box |
| AC38 | BR23 | Given Rina sends more than 100 reply posts in 15 seconds in production, then the global limiter answers 429 from the 101st request. | - | existing limiter tests |
| AC39 | BR24 | Given Rina posts a reply at 2026-12-16 03:00 UTC, then the thread shows 10.00 (Asia/Jakarta, UTC+7). | ticket detail | UI test |

## Abuse cases

Uploads, scoped data, and a repeatable document post are in scope. AB4 and AB5 of the template (a cross-scope read and a double submit) are mandatory. Each row becomes one test (T11).

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Attachment id guessing | Dani tries attachment ids 1, 2, 3 and so on | 404 for each id that is not of an own ticket. No difference between "missing" and "not yours" | BR18 | route test | draft |
| AB2 | Mismatched pair | Dani sends the number of his own ticket with the attachment id of Rina | 404 | BR18 | route test | draft |
| AB3 | Type spoof | An `.exe` renamed `.pdf`, a PNG with a declared type `application/pdf`, a script with a `.txt` extension and a NUL byte | Refused by content. Nothing stored | BR13 | service test | draft |
| AB4 | Oversize and count | A file of 5,242,881 bytes, a fourth file, a body of 100 MB | 413 or a refusal before the data is stored. The body is cut by the route limit | BR14, BR15 | route test | draft |
| AB5 | Double submit | The same reply post (same key) sent twice or in parallel, with or without files | One reply. Both answers hold it. One set of stored files | BR10 | service test (parallel) | draft |
| AB6 | Key misuse | The same key with another text or another file set, a key of another person, or a missing key | 409 `IDEMPOTENCY_CONFLICT`, an own new reply, or 422 | BR10 | service test | draft |
| AB7 | Stored script | HTML or script in a reply text or in a file name | Shown as text in the thread and the download | BR22 | UI test + QA black box | draft |
| AB8 | Header and path injection | A file name with CR or LF, a quote, or `../` | The stored name is random. The header holds a safe name. No header split | BR17, BR19 | service test | draft |
| AB9 | Tampered authority fields | A reply request carries `sender_id`, `status`, `created_at`, or a ticket number in the body | 422. The server sets them | BR6 | route test | draft |
| AB10 | Wrong role | IT Admin, IT Staff, Eka, or Z posts a reply or downloads a file | 403. No change | BR1, BR18 | route test | draft |
| AB11 | Wrong state | A reply on `cancelled` or on any status but `new` | 409. No reply | BR4 | service test | draft |
| AB12 | Partial failure | The storage fails after one file, or the database fails after the files reach the storage | No reply row, no ticket row, and no stored file (the orphan file is deleted or logged) | BR12 | service test with a failing double | draft |
| AB13 | Upload cut | The network drops or the 60-second timeout ends the upload | No reply and no stored file. The form keeps its content (TK-06) | BR12 | QA black box + service test | draft |
| AB14 | Upload flood | One Requester sends 100 posts of 3 files of 5,242,880 bytes in 15 seconds (1,572,864,000 bytes) | The global limiter answers 429 above 100 requests. The byte cost is open (round-2 candidate 3) | BR23 | existing limiter tests | open |
| AB15 | Malicious file | A PDF with active content, or a file with malware | Open. No scan in the FRM (round-2 candidate 1). `attachment` lowers the risk | BR13, BR19 | not decided | open |
| AB16 | Access after key loss | A person that lost the Requester key asks for an old reply or file | 403. The data stays | BR1 | service test | draft |
| AB17 | Log leak | A reply text or a file content appears in a log line | No log line holds either | BR21 | white box | draft |

## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; FRM-IT-03 §XI no. 12 and 13; `docs/prd/README.md` S3 |
| C2 | Actors, permissions, scope | Partial | Requester gate and scope are clear (S2 BR1, BR12, BR13; BR1, BR2, BR18). Who replies in S3: Q2 |
| C3 | Scope and non-goals | Clear | `Scope`, `Non-goals`; S2 Q2 and `docs/prd/README.md` (S5, S6, S9 own the rest) |
| C4 | Rules and examples | Partial | BR1 to BR24 each have an example in AC1 to AC39. Rules with a pending question stay `draft` (Q1 to Q5, A1) |
| C5 | Data, lifecycle, delete strategy | Partial | Delete and edit: Q5. Retention of files and replies: round-2 candidate 5. Storage place: Q1 |
| C6 | States and transitions | Clear | One validator row, `new` only, no status effect (BR4, BR5; FRM §VII; ADR 0013). T10 and T13 are S6 |
| C7 | UX flow and list mode | Partial | The reply thread is a list. Its loading mode needs the user (`AGENTS.md` → Open decisions): round-2 candidate 6. Screens come in `ui.md` after Ready |
| C8 | Edge, failure, and abuse cases | Partial | AB1 to AB17. Virus scan (AB15) and upload cost (AB14) are open |
| C9 | Integrations and background work | Missing | The storage place is open (D8, Q1). No job is needed unless a scan is chosen (round-2 candidate 1) |
| C10 | Non-functional, privacy, compliance | Partial | Limits are clear (BR14, BR15, A1). Upload rate, retention, and personal data in files: round-2 candidates 3 and 5 |
| C11 | Impact on modules and the contract | Partial | `Codebase findings` → Affected. The shape of the create request depends on Q3 |
| C12 | Terminology | Partial | "Reply (Balasan)" and "Attachment (Lampiran)" are not in `docs/product-context.md`. Add them at the design step |
| C13 | Completion signal | Partial | AC1 to AC39 are the signal. They hold only after Q1 to Q5 are answered |

## Clarifications

### Session

(empty)

## Ready

(empty)

## Questions (round 1)

Five questions, ordered by impact times uncertainty. Questions are in plain Indonesian for the user. Q1 is the open decision D8: slice S3 cannot pass Ready without it.

**Q1 — Integrations (C9): Di mana berkas lampiran disimpan?**
Kenapa penting: Pilihan ini menentukan layanan apa yang harus disiapkan tim IT, biaya, dan cara backup. Tanpa jawaban ini, slice S3 tidak bisa lanjut (keputusan terbuka D8).
1. Penyimpanan berkas terpisah di luar aplikasi, jenis "S3" (seperti Google Drive untuk aplikasi), bersifat privat (rekomendasi) — pola ini sudah ditulis di skill `file-upload`, library Bun mendukungnya, dan FRM meminta "lokasi privat". Tim IT harus menyiapkan bucket dan kunci akses; belum ada pengaturan ini di kode. [`.agents/skills/file-upload/SKILL.md`; <https://bun.sh/docs/api/s3>; FRM-IT-03 §XII]
2. Folder di server aplikasi sendiri — tidak butuh layanan baru, tetapi berkas ikut hilang bila server diganti, dan sulit bila servernya lebih dari satu. [Guessing]
3. Di dalam database PostgreSQL — satu backup untuk semuanya, tetapi database membengkak: satu kiriman bisa 3 × 5 MB = 15 MB. [Guessing]

**Q2 — Actors (C2): Siapa yang boleh membalas di S3, padahal Admin IT baru bisa membuka tiket mulai S5 dan Staf IT mulai S6?**
Kenapa penting: Menentukan apakah balasan di S3 hanya ditulis Pemohon dan belum dibaca tim IT, atau S3 harus membuka sebagian layar IT lebih awal.
1. Hanya Pemohon yang membalas di S3 (rekomendasi) — sesuai jawaban S2 Q2: Admin IT dan Staf IT belum bisa membuka tiket sebelum S5 dan S6. Balasan Pemohon baru dibaca tim IT setelah S5, dan uji balasan antar pihak (PR-02, PR-06) selesai di S5 dan S6. [`docs/modules/ticket/README.md` BR13, Q2; `docs/prd/README.md` S5, S6]
2. Admin IT juga boleh membalas di S3 — percakapan dua arah lebih cepat, tetapi Admin IT harus bisa membuka tiket, jadi sebagian layar S5 dikerjakan lebih awal dan jawaban S2 Q2 berubah. [FRM-IT-03 §IV (matriks "Membalas tiket"): Admin IT membalas semua tiket]
3. S3 dikerjakan sesudah S5 — Admin IT bisa membalas penuh sejak awal, tetapi urutan slice di PRD berubah dan S3 menunggu. S6 tetap sesudahnya. [`docs/prd/README.md` Delivery slices (S3 bergantung pada S2 saja)]

**Q3 — Rules (C4): Kalau Pemohon membuat tiket dengan beberapa lampiran dan satu lampiran ditolak, apa yang terjadi pada tiketnya?**
Kenapa penting: Menentukan apakah buat tiket menjadi satu kiriman berisi teks dan berkas (kontrak S2 yang sudah dikunci berubah), atau ada langkah kedua setelah tiket dibuat.
1. Tiket tidak dibuat sama sekali; semua berkas dan teks ditolak bersama, Pemohon memperbaiki lalu kirim ulang (rekomendasi) — FRM menyebut buat tiket sebagai satu kiriman berisi berkas (multipart) dan semua tindakan berjalan dalam satu transaksi, sehingga tidak ada tiket setengah jadi. Endpoint buat tiket di S2 harus berubah. [FRM-IT-03 §XIV (`POST /api/tickets` multipart), §XV (satu transaksi), TK-05]
2. Tiket dibuat dulu tanpa berkas, lalu lampiran ditambahkan sesudahnya — endpoint S2 tidak berubah, tetapi tiket bisa ada tanpa lampiran yang dijanjikan dan Pemohon harus mengunggah ulang. [Guessing]
3. Tiket dibuat dengan berkas yang valid saja; berkas yang ditolak dilewati dengan pesan — Pemohon tidak kehilangan tiket, tetapi tiket bisa kurang lampiran tanpa disadari. [Guessing]

**Q4 — Non-functional (C10): Bagaimana Pemohon mengunduh lampiran?**
Kenapa penting: Menentukan seberapa ketat hak akses dicek saat unduh, dan seberapa berat beban server aplikasi.
1. Lewat server aplikasi; setiap unduhan dicek hak aksesnya, dan berkas selalu diunduh, tidak dibuka di halaman (rekomendasi) — ini bunyi FRM. Konsekuensinya server aplikasi ikut mengirim berkas sampai 5 MB. [FRM-IT-03 §XV (Lampiran); <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Disposition>]
2. Server aplikasi membuat tautan sementara langsung ke penyimpanan (berlaku beberapa menit) — server lebih ringan, tetapi hak akses dicek sekali saat tautan dibuat, dan siapa pun yang memegang tautan bisa mengunduh sampai tautan kedaluwarsa. Cocok hanya bila jawaban Q1 adalah nomor 1. [`.agents/skills/file-upload/SKILL.md` §3; <https://docs.aws.amazon.com/AmazonS3/latest/userguide/ShareObjectPreSignedURL.html>]

**Q5 — Data (C5): Bolehkah Pemohon mengedit atau menghapus balasan atau lampiran yang sudah terkirim?**
Kenapa penting: Menentukan apakah balasan dan lampiran bersifat tetap seperti riwayat, dan siapa yang bisa menarik data yang salah kirim, misalnya sandi atau data pribadi.
1. Tidak boleh; balasan dan lampiran tetap tersimpan bersama tiketnya (rekomendasi) — sama dengan S2, yang tidak menghapus tiket, dan FRM mencatat semua tindakan. Produk tiket lain juga tidak mengizinkan komentar diubah atau dihapus oleh agen. Risikonya, data yang salah kirim tidak bisa ditarik oleh Pemohon. [`docs/modules/ticket/README.md` BR11, A6; FRM-IT-03 NF-05; <https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_comments/>]
2. Pemohon boleh menghapus balasan atau lampiran miliknya; isinya hilang tetapi jejak "dihapus" tetap ada — data salah kirim bisa ditarik, tetapi butuh aturan batas waktu dan siapa yang masih bisa melihat jejaknya. Ini pola "hapus dengan tanda" di skill `file-upload`. [`.agents/skills/file-upload/SKILL.md` §3 (Delete)]
3. Tidak boleh oleh Pemohon; hanya Admin IT yang dapat menyunting isi (menghitamkan) mulai S5 — data salah kirim tetap bisa dibersihkan lewat Admin IT, tetapi S3 sendiri tidak punya jalurnya. [Guessing; pola penyuntingan Zendesk di sumber Q5 opsi 1]

### Round-2 candidates (not asked yet)

1. **Virus scan** (C8, C9). The FRM checks type and size only. OWASP recommends a scan. A scan adds a service (`clamd`) and a worker or a call. Options: no scan, a scan at upload, a scan after upload with a quarantine state. AB15.
2. **Meaning of "5 MB"** (C10). 5,000,000 bytes or 5,242,880 bytes. Default A1: 5 MiB, as in the skill. WB-10 tests the edge.
3. **Upload cost limit** (C10). Keep the global limiter only (S2 Q9), or add a limit on the number of posts with files per person per hour, or a total file size per ticket. Weak point 7, AB14.
4. **Version and `updated_at` of a reply** (C6). Does a reply carry the ticket `version` and raise it (FRM §XV), and does the ticket move to the top of the list (S2 BR14, order by latest change)? Weak point 12.
5. **Retention and personal data in files** (C5, C10). How long files and replies stay, and the warning against passwords in a reply (S2 BR30 covers the description). Weak points 10 and 13, S2 A6.
6. **List mode of the reply thread** (C7). Paged 20 rows (as S2 D3 for the history), or a "Muat lagi" button. `AGENTS.md` → Open decisions needs the answer for each list screen.
7. **Role label of a sender** (C4). The role shown on an old reply: the role at the time of posting, or the current role of the person. A person may change role in ERP. Default: the role at the time of posting [Guessing].
8. **Where a reply shows in the history** (C4). A reply as one history entry, or the thread and the history as two lists. Affects `ui.md` and the S2 change types.
9. **Exact test for TXT** (C13). What "valid text" means: UTF-8 only, no NUL byte, an allowed size. Weak point 4. A design item for `ARC` unless the user wants a stricter rule.
10. **A reply with files and no text** (C4). BR16 follows the FRM ("Isi balasan wajib"). Ask only if the user wants a screenshot-only reply.

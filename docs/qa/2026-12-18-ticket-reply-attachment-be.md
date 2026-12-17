# QA: ticket-reply-attachment (S3), backend only

Date: 2026-12-18 · Branch: none (BE track merged in PR #110; QA runs on `origin/main`) · Plan: [2026-12-16-ticket-reply-attachment](../plans/2026-12-16-ticket-reply-attachment.md)
Modules: [ticket/reply](../modules/ticket/reply/README.md)
Head commit: `52b6c74` (`origin/main`, merge PR #162; CI "SOP Gate" success) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS on `52b6c74` and again in the regression on `b533e56`. BB29 and WB14 (migration) are PASS through the CI migration run on `b533e56`. Three BB rows stay UNVERIFIED with a reason and a covering proof (BB26 → WB9; BB27 → WB10; BB28 → WB12). N/A rows: BB30, WB15. No high or medium finding.

> Scope: backend only. The production code of `apps/api` and `packages/shared` is the same at `e05950a`, `8771c57`, and `52b6c74` (`git diff --stat`: test files only). No row of this report was taken at `8771c57`.
> The FE track is on `main` since PR #162. Its screens are covered by `docs/qa/2026-12-17-ticket-fe-takeover.md` (QA holder Mikael). UI-only rows here say "N/A — BE-only scope".
> The name suffix `-be` is the user's choice, not a rule of `docs/qa/README.md`.

## Environment

- API `127.0.0.1:4110` (`NODE_ENV=development`, worktree of `52b6c74`), worker running. Database `ticketing_qa_bb_test` and Redis `REDIS_DB` 4 in the disposable containers `ticketing-qa-pg` (`127.0.0.1:55433`) and `ticketing-qa-redis` (`127.0.0.1:56380`), reused from batch 1. No new container. No container of another project was used.
- Provider: scratch OpenID Connect stub on `127.0.0.1:3910` (not ERP-FLAMBOYAN). Every login runs the real API flow.
- Storage: a scratch S3-type fake on `127.0.0.1:3920` (in memory, path style, bucket `dummy-test`). It stores PUT, removes DELETE, and serves a GET only with presign query parameters that are not expired. It does **not** verify the SigV4 signature and is not a real bucket. Rows that need a real bucket are UNVERIFIED.
- Accounts (stub claims, no password exists): Rina, Dani, Hana (Requester preset), A1 (IT Admin preset), S1 and S2 (IT Staff preset), Z (`is_system`, no key), Eka (Requester + IT Staff).
- Fixture: one resolved ticket with `resolved_at` and `close_allowed_at` moved into the past (inside the CHECK `tickets_close_after_resolve`), to reach `closed`. Every other state comes from the real S5 and S6 endpoints.
- Files: a 1×1 PNG, a minimal JPEG, a minimal PDF, a UTF-8 text, the first bytes of an EXE (`MZ`), a GIF header, a ZIP header (DOCX).
- Run: `u2` (24 checks). An earlier run `u1` stopped on a driver error (wrong field name `name` for `original_name`) and is not used.

### Gate and automated tests (`52b6c74`)

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch, `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on `src/test/ticket/reply`, `src/test/ticket/attachment-cleanup`, `src/test/lib/s3.test.ts`, `ticket.create.files.service`, the S5 files, `ticket.route`, `route-keys.route`, `ticket.rate-limit.route`, `src/test/middleware`, `ticket.text-control.route`, `ticket.text-nul.route` | 0 | 884 pass, 0 fail (33 files) |
| `bun run --cwd apps/api test:migration` | not run | UNVERIFIED: the migration tests accept only a local `:5432` database (`src/test/test-environment.ts`, `isLocalTestDatabaseUrl`); port 5432 belongs to another project |

### Regression on `b533e56` (2026-12-18)

`origin/main` moved after the run above. PR #168 to PR #173 merged: the Issue #148 fixes (PR #169, PR #170), the BE gap tests (PR #171), and docs. QA moved the test worktree to `b533e56` (CI "SOP Gate" success, `ci-ok` green). QA restarted the API and the worker from that commit and reset the black box database and Redis db 4 to empty. The containers `ticketing-qa-pg` and `ticketing-qa-redis`, the OpenID Connect stub, and the S3-type fake were reused. Port 5432 was not touched.

| Command | Exit | Output |
|---|---|---|
| `bun run check:bun` | 0 | Bun 1.4.5 matches the pin |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch 22 pass, `tsc --noEmit` clean |
| `bun run --cwd packages/shared gate` | 0 | `tsc --noEmit` clean; 724 pass, 0 fail (36 files) |
| `bun run --cwd apps/api test` (full suite, `ticketing_qa_test`) | 0 | 2,883 pass, 0 fail, 0 skip (170 files) |
| `bun scripts/check-parity.ts --strict` | 0 | 0 error, 0 warn |
| `bun run --cwd apps/api test:migration` | not run locally | The script accepts only a local `:5432` database, and port 5432 belongs to another project. CI ran it on `b533e56`: run `50147767269`, job `backend-migration`, 170 pass, 0 fail (14 files) |
| black box driver of this report, run `g2` on `b533e56` | 0 | 24 checks: 23 PASS. The driver marks BB15 FAIL because it expects 200 for a link; the answer is 201 ×3, as `reply/api.md:24` says and as BB15 records. BB15 stays PASS |

- Production code changed since `52b6c74` that this slice uses: `reply.service.ts` (Issue #148 G07: reasons for the remaining `!`); `attachment-cleanup.service.ts` (D09: one batch of two statements); `attachment-cleanup.queue.ts` (A06: attempts 3 and exponential backoff on the retry scheduler).
- Issue #148 items for this slice: G07, D09, and A06 are verified by a code read and pass in the full suite (`attachment-cleanup.service.test.ts`, `ticket-attachment-cleanup.schedule.test.ts`).
- Limits: `test:migration` ran in CI only. BB26 (real bucket), BB27 (failing storage), and BB28 (production limits) stay UNVERIFIED. The storage is a fake that does not verify signatures.

## Black box

Cases from the AC rows of `docs/modules/ticket/reply/README.md`. Real HTTP. No token, cookie, or signed link appears in the evidence.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1, AC9, AC19, BR1, BR3, BR5, BR6, BR11 | main | Rina replies on her `new` ticket (version 1, new key); detail; `/changes` | 201; text, sender Rina, role `requester`; ticket `new`, priority null, version 2; one `replied` row by Rina without the text | as expected | PASS | response excerpt |
| BB2 | AC2, AC3, AC4, BR1, BR2, AB10 | permission | On Rina's unassigned `new` ticket: A1; Z (`is_system`, no key); S1 (not assignee); Eka; no token; Dani; Dani on a missing number | A1 201; S1 404; Eka 404; 401; Dani 404 with the body of a missing ticket. Z: README AC2 says "stored", rbac BR8 says an actor key is needed | A1 201; **Z 403**; S1 404; Eka 404; 401; Dani 404, same body | PASS | status lines. Z follows rbac BR8; see Q1 |
| BB3 | AC5, AC6, AC10, AC17, AC21, BR3, BR6, BR10, BR11, AB9, L201, L202 | negative | 2000 chars; 2000 + 2 spaces; then 2001 chars, empty, spaces, extra `sender_id`, `role`, `created_at`, `status`, no key, no version, NUL, BEL, U+202E, U+0085, a JSON body; then a text with tab, LF, CR | 201, 201; 422 ×14 and no reply; 201 | 201, 201; 422 ×14, +0 replies; 201 | PASS | status per case, row count |
| BB4 | AC11, BR7 | negative | `PATCH` a reply | 404 (no route) | 404 | PASS | status line |
| BB5 | AC12, AC13, AC14, BR8, BR9, BR2 | main | 21 replies; `GET /replies` pages 1 and 2; `take=101`, `page=0`, `sort=asc`; Dani reads the thread | 20 + 1, total 21; "pertama" before "kedua"; sender name and role; 422 ×3; 404 | as expected | PASS | response excerpt |
| BB6 | api.md reply item, H04 | main | Keys of a reply item | no sender id, `sub`, key, hash, or object key | `attachments, body, created_at, deleted_at, id, kind, removable, sender, sender_role` | PASS | key list |
| BB7 | AC15, AC16, AC18, AC20, AC66, BR10, BR11, AB5, AB6, AB27 | main | Key K: post; same again; K with another text; K with another file set; Dani uses K on his ticket; Rina uses K and the same text on her other ticket; a stale version | 201; 200 with the first reply; 409 `IDEMPOTENCY_CONFLICT` ×2; 201; 409 `IDEMPOTENCY_CONFLICT`; 409 `STALE_VERSION`; one new reply | as expected | PASS | status lines, row counts |
| BB8 | AB5, AC16, BR10, BR12 | abuse | The same reply with a file (key K2) twice at the same moment | one reply (201 and 200); one stored object | 201/200; +1 object | PASS | status lines, storage key count |
| BB9 | AC23, AC33, BR13, BR18 | main | Reply with `scan.pdf`, `foto.jpg`, `foto.png`; reply with `log.txt`; a link for each; download | 201, 201; the same bytes as the original for each | as expected (4 of 4) | PASS | byte compare |
| BB10 | AC22, AC24, AC25, AC26, AC27, AC29, AC67, BR12–BR16, AB3, AB4 | negative | Replies with: `foto.png` + `virus.pdf` (EXE bytes); GIF; DOCX; `laporan.html` (text); `foto.pdf` (PNG bytes); no extension; name `../`; `script.txt` with a NUL byte; 0 bytes; 4 files; 5,242,881 bytes; a file with no text | 422 each, 413 for the oversize; no reply, no attachment row, no object | 422 ×10; 413; 422; +0 replies; rows 10 → 10; +0 objects | PASS | status per case, row and key counts |
| BB11 | AC25, AC26, AC67, BR13–BR15, AB3 | boundary | 5,242,880 bytes; `scan.PDF` (PDF bytes); `a.pdf.txt` (text); a PNG declared `application/pdf`; 3 files | 201 each | 201 ×5 | PASS | status per case |
| BB12 | AC28, AC31, BR12, BR16 | main | Create with `foto.png` and `log.txt`; create with `foto.png` and `virus.pdf` | 201, 2 attachments in the detail; 422, no ticket, no object | as expected | PASS | response excerpt, counts |
| BB13 | AC30, BR16 | negative | `PATCH` the ticket as multipart with a file | 422; ticket unchanged | 422; `new\|1` | PASS | status line |
| BB14 | AC32, AC40 (data), BR17, BR22, AB7, AB8 | abuse | Reply text `<script>…`; files named `../../etc/passwd.png`, `<img src=x onerror=alert(1)>.png`, and a name with CR, LF, and a quote; link of the third | 201; text and names as data; object keys with nothing of the names; a disposition value without CR or LF | 201; stored names `passwd.png`, the tag as text, the third with `%0D%0A` as plain characters; keys clean; `filename="a_0D_0ASet-Cookie_ x_1_22.png"` | PASS | response excerpt, key check. "Shows as text, nothing runs": N/A — BE-only scope |
| BB15 | AC34, AC35, AC36, AC56, BR18, AB1, AB2, AB24 | permission | Link request: Dani on Rina's ticket; Dani with his own ticket number and Rina's attachment id; Dani with an unknown id; ids `1`, `2`, `abc`; S1 (assignee), A1, Z; S2 (not assignee); no token | 404 ×3 with one body and no `url`; 422 for malformed ids; 201 for S1, A1, Z (`api.md:24`); 404; 401 | 404 ×3, same body, no `url`; 422 ×3; 201 ×3; 404; 401 | PASS | status lines, body compare. The driver first expected 200; `reply/api.md:24` says 201 |
| BB16 | AC37, AC54, AC55 (issue side), AC58, BR19 | main | Links for `foto.png`, `scan.pdf`, `foto.jpg`, `log.txt` | `inline` + `image/png`, `application/pdf`, `image/jpeg`; `attachment` + `text/plain` for TXT; `private, no-store`; `X-Amz-Expires=300`; `expires_at` about now + 300 s | as expected; TXT type `text/plain; charset=utf-8`; ttl 300 s | PASS | query parameters of the link (the signature is not recorded) |
| BB17 | AC38, BR20 | permission | GET the object address without the query; with an expired date; GET the attachment through an app path without `/links` | storage refuses both; the app has no direct file route | 403; 403; 404 | PASS | status lines. The refusal comes from the fake; a real bucket policy is BB26 |
| BB18 | AC43, AC46, AC50, AC53, BR11, BR25–BR27 | main | Delete a reply: stale version; no version; current version; again with the new version; thread; history | 409 `STALE_VERSION`; 422; 200, version + 1; 200 with no change; `body` null and `deleted_at` set; one `deleted` row by Rina without the text | as expected (v4 → 5, then 5) | PASS | response excerpt |
| BB19 | AC44, AC52, AC59, BR26, BR28, BR29, AB19, AB24 | main | Delete only the attachment of a reply; thread; link request by Rina and A1; use the link issued before the delete | 200; text stays; attachment `deleted_at` set and `original_name` null; object removed; 404 ×2; the old link gets 404 from the storage | as expected (objects 26 → 25) | PASS | response excerpt, key count |
| BB20 | AC45, AC51, BR25, BR28 | main | Delete a reply with 2 attachments; delete the attachment of the create request | 200; both objects removed; links 404 ×2; 200 and the detail marks the file deleted | as expected | PASS | key count, response excerpt |
| BB21 | AB22, BR27 | abuse | Replay the delete of the old reply after a new reply | 200 no-op; the new reply stays | as expected | PASS | response excerpt |
| BB22 | AC47, AC63, BR1, BR27, AB9, AB10, AB20, AB26 | permission | Dani deletes Rina's reply and attachment; A1, S1, Z delete; no token; Rina deletes the IT reply and its file; delete with extra `status`; unknown reply id; Eka deletes Rina's reply | 404, 404, 403, 403, 403, 401, 404, 404, 422, 404; nothing changes. Eka: README AC63 says 403; her `reply-own` key gives 404 | as expected; **Eka 404**; version unchanged | PASS | status lines. See Q2 |
| BB23 | AC7, AC8, AC48, AC49, BR4, BR25, AB11 | negative | Tickets in `in_progress`, `waiting_requester`, `resolved`, `closed`, `rejected`, `cancelled`: Rina deletes her reply and, in the final statuses, replies | delete 200 in the two live statuses; delete 409 and reply 409 `INVALID_STATUS_TRANSITION` in the four others | as expected | PASS | status lines |
| BB24 | AB16, BR1 | permission | Hana loses every key and logs in again: thread, link, delete, reply | 403 ×4; data unchanged | 403 ×4; unchanged | PASS | status lines, row counts |
| BB25 | AC39, AC57, BR21, BR30, AB17 | main | Read the API log (`LOG_LEVEL=http`, 11,261 lines), the worker log, and `logging_activities` after the run | no `X-Amz-Signature`, no reply text; one `CREATE` row per link naming the ticket and the file id, no link | 0 hits for the signature and for two reply texts; row "Tautan lampiran tiket TKT-<n> berkas <id>"; 0 rows with `X-Amz` or `http` | PASS | `grep -c`, row check |
| BB26 | AC38, AC55 (use at 301 s), AC59 (real storage) | – | A real private bucket refuses an unsigned or expired request | – | not run: no real S3-type bucket here; the fake does not verify signatures | UNVERIFIED | WB9 for the code side |
| BB27 | AC64, AC65, AB12, AB13, AB21 | – | Storage delete failure, `storage_cleanup` row, daily sweep, upload cut | – | not run: needs a failing storage or a held request. `storage_cleanup` held 0 rows after the run | UNVERIFIED | WB10 |
| BB28 | AC41, AB14 | – | 101 reply posts in 15 s with production limits | – | not run: the API runs with development limits | UNVERIFIED | WB12 |
| BB29 | AC68 (migration part) | – | Backfill of `uploader_id` on old rows | a create file gets the Requester, a reply file the sender | not run locally (`test:migration` needs `:5432`). CI "SOP Gate" run `50147767269`, job `backend-migration`, on `b533e56`: `ticket-attachment-uploader.migration.test.ts` → "backfills a create file with the requester and a reply file with the sender (AC68)" passed | PASS (CI) | CI log. The write side is in BB22 and WB7 |
| BB30 | AC42, AC60, AC61, AC62; the screen parts of AC12, AC40, AC43 | – | Thread time in WIB, photo viewer, dialogs | – | – | N/A | N/A — BE-only scope (FE: `docs/qa/2026-12-17-ticket-fe-takeover.md`) |

Abuse cases without a row above (added after the mapping audit of 2026-12-18): AB15 (malicious file, no scan) and AB23 (link sharing inside 5 minutes) are accepted risks in the README and have no case. AB18 (delete to hide evidence) is BB18: the mark and the `deleted` history row stay. AB25 (inline script in a file) is BB16: the type is forced from the content and TXT is `attachment` only; the browser side is N/A — BE-only scope.

## White box

Code at `52b6c74`. Each named test file was opened before the row was written (L184).

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1, BR23 | `apps/api/src/modules/application/ticket/reply/reply.route.ts:22-55` | read keys on the thread and links; reply keys on the post; `ticket:reply-own` on both deletes | `apps/api/src/test/ticket/reply/reply.route.test.ts`; `reply.delete.route.test.ts` → "AC2, AB10: 403 for %s on each route, and nothing changes"; `attachment.link.route.test.ts` → "AC2, AB10: 403 for %s, the helper is not called, and no row exists" | PASS | L203: QA did not check whether each 403 fixture has a person row; BB2 and BB22 prove the status with real logins |
| WB2 | BR2, BR4, BR5, BR10, BR11 | `reply.service.ts:235-365` (`postReply`); `ticket.utils.ts:59-61` (`reply` from the live statuses) | scope 404 → replay → version 409 → status 409 → files 422 → write | `reply.post.service.test.ts` → "AC4: another person's ticket and a missing ticket give the same 404", "AC20: a stale version gives 409 STALE_VERSION and wins over a wrong status", "AC7, AC24: a wrong status with a current version and virus.pdf gives 409 INVALID_STATUS_TRANSITION and no object is put", "AC15: the same key and body gives 200 with the first reply, …", "AC16, AB6: another text, another file set, or one changed byte gives 409 …", "AC66, AB27: …" | PASS | |
| WB3 | BR3, BR6, L202 | `packages/shared/src/ticket/reply/reply.schema.ts:12-20` | trim, 1–2000, `noControlCharactersMultiline`, strict object | `apps/api/src/test/ticket/ticket.text-control.route.test.ts`; `ticket.text-nul.route.test.ts` | PASS | |
| WB4 | BR12, AB5 | `reply.service.ts:352`, `:365`; `internal/attachment.shared.ts:41-55`, `:77` | checks before any put; objects of a lost or replayed request are discarded | `reply.post.service.test.ts` → "AC22, AC24: a current version, a valid status, and virus.pdf gives 422 with the index of the file, no put, no row", "AC16: a lost race with the same key and another payload gives 409 IDEMPOTENCY_CONFLICT, and the objects it uploaded go" | PASS | |
| WB5 | BR13, BR15, BR17 | `apps/api/src/lib/document-file.ts:17-19` (signatures), `:21-33` (TXT: UTF-8, no NUL), `:48` (`cleanFileName`), `:101` (`checkDocumentFile`), `:110` (`generateObjectKey`) | kind from bytes; extension must match; random key | `reply.post.service.test.ts` → "AC23: PDF, JPG, PNG, and TXT are accepted, …", "AC67: scan.PDF with a PDF and a.pdf.txt with text are accepted", "AC26: a file of 5,242,881 bytes gives 413 with no put and no row", "AC27: 0 bytes gives 422", "AC32, AC40: a file is stored with a random key and a cleaned name, …" | PASS | |
| WB6 | BR14 | `internal/attachment.shared.ts:27`; `internal/multipart.shared.ts:38` | more than 3 files → 422 | `ticket.route.test.ts` → "AC25: 4 files give 422 with `files` in details and nothing stored" | PASS | |
| WB7 | BR25–BR28, BR31 | `reply.service.ts:83-115` (`deleteReply`), `:120-154` (`deleteAttachment`, `uploader_id` at `:128`), `:94`, `:138` (kind guard) | own item only; final status 409; repeated delete no-op | `reply.delete.service.test.ts`; `attachment.delete.service.test.ts` → "AC44: one file of a reply is marked, …", "AC50: a second delete with the new version gives 200, …", "AC63, AB26: a file of another sender's reply gives the 404 of a missing file, …", "AC68: the stored uploader decides, …" | PASS | |
| WB8 | BR18, BR19, BR29, AB19 | `reply.service.ts:165-190` (`FOR SHARE` at `:174`, presign at `:190`); `apps/api/src/lib/s3.ts:145-152` | scope and live file re-checked inside the lock, then the link | `attachment.link.service.test.ts` → "AC58: the type comes from the stored kind whatever the name says …", "AC56, AB24: another Requester gets 404, the helper is not called, and no row exists", "AC52, AB24: a deleted file gives 404, no presign call, and no row", "AC59: after a delete a new link gives 404, and the object delete ran once"; `attachment.link.route.test.ts` → "AC34, AC35, AC36, AB1, AB2: … give one 404 body" | PASS | |
| WB9 | BR20, AC38 | `apps/api/src/lib/s3.ts:91-101` | no public ACL on the put; signed, short links only | `apps/api/src/test/lib/s3.test.ts` → "AC38: the put asks for no public ACL, and the only address the API gives is signed and short" (added by PR #161) | PASS | The bucket policy itself is an operations task (ADR 0014) |
| WB10 | BR12 (cleanup), AC64, AC65 | `internal/attachment.shared.ts:69`, `:77` | a failed delete writes a `storage_cleanup` row with the key only | `attachment.delete.service.test.ts` → "AC64, AB21: a failing object delete gives 200 and one deleted_item row with the key only"; `apps/api/src/test/ticket/attachment-cleanup/attachment-cleanup.service.test.ts` | PASS | |
| WB11 | BR21, BR30 | `reply.controller.ts` (link handler); `reply.service.ts:190` | the log row names the ticket and the file id only | `attachment.link.service.test.ts` → "AC57: one row with the person, the file, the time, and the expiry; the row and the log hold no link and no signature"; `attachment.link.route.test.ts` → "AC57, BR21, BR30, S02: …" | PASS | |
| WB12 | BR23 (limiter), AC41 | `apps/api/src/app.ts:78-90` | global limiter only | `apps/api/src/test/ticket/ticket.rate-limit.route.test.ts` → "AC41: the reply post after the limit gets 429 and writes no reply" (added by PR #161) | PASS | |
| WB13 | L185 | `reply.service.ts:83-115`, `:235-365` | the delete and the post answer the reply item, not a ticket detail with history-derived fields | BB1, BB18 | PASS | No stale derived field found |
| WB14 | BR31 (migration) | `apps/api/prisma/migrations/20261217055316_ticket_attachment_uploader/migration.sql:6-10` | backfill of `uploader_id` | `apps/api/src/test/migration/ticket-attachment-uploader.migration.test.ts` → "backfills a create file with the requester and a reply file with the sender (AC68)" | PASS (CI) | Not run locally (`:5432`). CI "SOP Gate" run `50147767269`, job `backend-migration`, on `b533e56`: 170 pass, 0 fail |
| WB16 | BR7, BR8, BR16 | `reply.route.ts:22-55` (no PATCH or PUT registration; readers of the thread); `packages/shared/src/ticket/reply/reply.schema.ts:12-20` (the text is required also with files) | no edit route; every reader of the ticket reads every reply; files are optional, the text is not | `reply.read.service.test.ts` → "AC14: 21 replies give 20 on page 1 and 1 on page 2, total 21, and the files of the page stay with their reply"; BB4 (PATCH 404), BB5 (thread per reader), BB10 (a file with no text 422), BB12 (create with files) | PASS | Row added after the mapping audit of 2026-12-18 |
| WB15 | BR9 (screen), BR22, BR24 | – | web | – | N/A | N/A — BE-only scope |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-ticket-reply-attachment-be-security.md` | 0 | PASS |
| fe | covered by `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

CODE review (another model family): rounds 1 to 3, last verdict APPROVED, record `docs/reviews/2026-12-17-ticket-reply-attachment-be-code-r3.md`.

QA security checks on `52b6c74`: IDOR on replies, attachments, and links (BB2, BB15, BB22); type spoof and oversize (BB10, BB11); name and header injection (BB14); idempotency misuse and parallel posts (BB7, BB8); access to a deleted file (BB19, BB20); access after key loss (BB24); log leak (BB25); control characters (BB3). No high or medium security issue found. Nothing was sent through a private channel for this report.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | BB2 | `docs/modules/ticket/reply/README.md:214` (AC2) says a reply of Z (`is_system`, no key) is stored. The reply keys are actor keys, so the code answers 403 (rbac BR8). Re-check on `b533e56`: AC2 now says 403 for Z (PR #159, `6090d18`). | SA | fixed in `6090d18` |
| Q2 | low | BB22 | `docs/modules/ticket/reply/README.md:275` (AC63) and AB10 say Eka gets 403 on a delete. Eka holds `ticket:reply-own`, so the guard passes and a ticket of another person answers 404 (rbac BR7, union). Re-check on `b533e56`: AC2 (`:214`) and AB10 (`:297`) now say 404 for Eka, and AC63 no longer names her (PR #159, `6090d18`). | SA | fixed in `6090d18` |

## Sign-off

- [x] Every BB and WB row is PASS, or UNVERIFIED or N/A with a reason and a covering proof. (PASS through CI: BB29, WB14. UNVERIFIED: BB26 → WB9, BB27 → WB10, BB28 → WB12. N/A: BB30, WB15. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of the module README maps to a row (machine check on `b533e56`: 126 ids, 0 missing).
- [x] No high or medium finding is open. (Q1 and Q2 are fixed.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).

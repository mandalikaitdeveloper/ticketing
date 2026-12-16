# CODE review round 2: ticket-assignment, BE track (S5), merge of S3

Reviewed commit: d19caad (merge commit 22e9cd0 of `feature/ticket-reply-attachment-be` at 4796a15 into the S5 branch, plus the follow-up test commit d19caad)
Stage: CODE (track `be`, Full tier, cap 5 rounds for the track)
Author: claude:claude-sonnet-5-5 (Claude Code)
Reviewer: Codex CLI, model gpt-6-luna, effort medium, `codex exec -s read-only`, new session
Round: 2. Earlier round: `docs/reviews/2026-12-17-ticket-assignment-be-code-r1.md` (S5 only, commit 87bb4b4, one low finding rejected). Exit code of the run: 0.

## Scope of this round

The S5 code was reviewed in round 1 and the S3 code in its own CODE review. This round reviews only what the merge changed:
- Diff 1: `git show --cc 22e9cd0` limited to `apps/api/src/modules/application/ticket/`, `apps/api/src/test/ticket/`, `apps/api/src/test/setup.reset.test.ts`, and `apps/api/docs/DATABASE.md`. A combined diff shows only the hunks that differ from both parents, so it is the merge resolution. It has 12 files and 2005 lines. Saved as `/tmp/ticketing-waves/s5-be/review-r2-merge-cc.diff`.
- Diff 2: `git diff 22e9cd0..HEAD`, one new test file, 171 lines. Saved as `/tmp/ticketing-waves/s5-be/review-r2-followup.diff`.

The dispatch named `git diff feature/ticket-reply-attachment-be...HEAD`. After the merge, the merge base of the two branches is the S3 head, so that three-dot diff repeats the whole S5 slice that round 1 already reviewed (33 files). The combined diff is the right input for "the merge resolution", and it stays under the 20 file limit, so no slicing was needed.

## Verdict (reply of the reviewer, as received)

Verdict: APPROVED
Summary: [Certain] Saya tidak menemukan temuan terbuka pada perubahan merge. Requester tetap dapat membalas dan menghapus item yang diizinkan pada tiket yang sudah ditugaskan; gate dan scope IT Admin tetap membatasi akses.

Findings:
- Tidak ada.

Coverage: Saya memeriksa instruksi repo, konteks produk, ADR 0013–0015, alur S2, alur S3, alur S5, matriks validator, route, service, mapper lampiran, serta tes validator dan tes lintas-slice baru. Cakupan mencakup akses, paparan data, idempotensi, race, N+1, transisi status dan assignment, urutan `allowed_actions`, serta tes guard. Checklist backend-code-review, backend-security-review, backend-auth, katalog aturan, dan pemetaan OWASP diperiksa.

Limitations: Saya tidak menjalankan tes atau gate sesuai instruksi. Klaim hasil tes dari pembuat tidak diverifikasi secara independen; berkas `.env` yang disebutkan tidak termasuk diff.

## Dispositions

No finding, so no disposition. The loop ends at the first `APPROVED`. The round counts as round 2 of the cap of 5 for the track.

## Author note: how each conflict was resolved

| File | Resolution |
|---|---|
| `ticket.utils.ts` | One table keyed by `(status, assigned)`. The S3 rows `reply` and `remove` joined as Requester actions with `assignment: "any"` and `to: null`. The S3 marker `"same"` became `null`. The rows sit after `cancel`, so a Requester gets `edit, cancel, reply, remove` in the S3 order. |
| `ticket.service.ts` | Imports of both slices. `toTicketDetail` computes the viewer actions once: `allowed_actions` and `attachments[].removable` (true only when the viewer holds `remove`, so never for the IT Admin). The S3 create with files stays as it was. |
| `reply/reply.service.ts` (S3 file, no text conflict) | Git merged the file without a conflict, but it called `transition` and `allowedActions` with a status only, which is the old signature. The author found it by a grep of the callers before the first typecheck and fixed it. The file now builds a `TicketState` from `assignee_id` (a raw `(assignee_id IS NOT NULL) AS assigned` in the lock query, a column in the other reads). |
| `ticket.route.ts` | S3 multipart create with `limitUpload`, the S3 `replyRoute` mount, and the S5 routes with the reader gate. The create keeps the Requester gate. |
| `ticket.controller.ts` | The S3 multipart create handler and the S5 handlers. |
| `DATABASE.md` | Union of both tables and enum rows; one sentence about the models. |
| `ticket.fixture.ts` | Union of the S3 helpers (bytes, `multipartBody`, `insertAttachment`, `insertReply`, `idleTransactions`) and the S5 helpers (`insertChange`, `raceOnHeldLock`). |
| `ticket.read.service.test.ts`, `ticket.route.test.ts` | Import lists merged. The S5 gate lists use `multipartBody(createBody(...))` for the create. |
| `ticket.utils.test.ts` | The S3 tests moved to the state signature, with an assigned and an unassigned case for each S3 row. Nothing of S3 was dropped. The `allowedActions` expectations for a Requester now include `reply` and `remove`. |
| Four S5 tests | They wrote `allowed_actions: []` or `["edit", "cancel"]` for a Requester. After the merge the correct value keeps `reply` and `remove` (BR17 locks only edit and cancel). The tests were changed to the merged behavior and their names say so. |

## Candidate lessons

1. A file that merges with no text conflict can still call a function with the old signature. After a merge, grep the callers of every function that the other branch also changed, before you trust the conflict list (`reply.service.ts`). The cross-slice test file guards the meaning (14 tests fail under a mutation).
2. For a merge review, send `git show --cc <merge>`: it shows only the resolution. The three-dot diff repeats the whole branch after a merge.
3. A new required env variable of a sibling slice (`S3_*`) stops `bun test` at the env check. A track slot needs the CI dummy values in its `.env` and `.env.test`.

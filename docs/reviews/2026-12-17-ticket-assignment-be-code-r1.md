# CODE review round 1: ticket-assignment, BE track (S5)

Reviewed commit: 87bb4b4 (diff base 4171fa4, 33 files, `git diff 4171fa4..87bb4b4`)
Stage: CODE (track `be`, Full tier, cap 5)
Author: claude:claude-sonnet-5-5 (Claude Code)
Reviewer: Codex CLI, model gpt-6-luna, effort medium, `codex exec -s read-only`, new session
Round: 1 (whole slice). Exit code of the run: 0.

## Verdict (reply of the reviewer, as received)

Verdict: REVISE
Summary: [Certain] Saya menemukan satu kasus yang mencatat aktivitas `UPDATE` ketika nilai target bawaan tidak berubah. Pemeriksaan kode dan tes yang dibaca tidak membuktikan seluruh klaim verifikasi; saya tidak menjalankan tes atau gate.

Findings:
- id: F1
  severity: low
  rule: S02
  path: apps/api/src/modules/application/ticket/target-default/target-default.controller.ts:14
  evidence: `saveHandler` selalu memanggil `logActivity` setelah `saveTargetDefaults`. Jika nilai saat ini `8, 24, 48` dan PUT mengirim nilai yang sama, tetap tercatat aktivitas perubahan meski tidak ada nilai bisnis yang berubah.
  fix: Bandingkan nilai lama dan baru dalam transaksi; tulis aktivitas hanya jika setidaknya satu nilai berubah.

Coverage: Saya membaca instruksi repo, konteks produk, modul assignment (README, API, flow), ADR 0013 dan 0015, task BE T7–T20 dan catatan plan yang terbaca, katalog aturan backend, checklist backend code review, security review, auth, serta OWASP. Saya meninjau alur service, validator, controller, route, schema, target-default, working-time, permission, app mount, person list, dan sebagian tes route, queue, validator, assignment, reassign, working-time, serta fixture.

OWASP coverage block of the reviewer: 17 lines. Idempotency, race conditions, N+1, A01, A02, A05, A06, A10, API3, API4, and API9: not found. A03, A04, A07, API10: n/a. A08 and A09: found (F1 only).

Limitations: Saya tidak menjalankan tes atau gate sesuai instruksi. Kontrak bersama dan migrasi milik ARC berada di luar cakupan yang diminta; klaim hasil tes dan scan hanya dapat dibandingkan dengan bukti laporan yang dibaca.

(The full reply is in the scratch folder of the run, `review-r1-out.md`. The coverage block above is a short form of its 17 lines.)

## Dispositions

**F1 (low, S02): REJECTED, with evidence. Recorded under "Accepted risks".**
The approved docs say that every save of the default hours writes one `UPDATE` row. The module docs name the case apart from the two endpoints that write only "when a value changed":
- `docs/modules/ticket/assignment/api.md:36`: the row of `PUT /api/app/target-defaults` says "Writes the activity log `UPDATE`" with no condition. The rows of `change-type` and `change-priority` say "when a value changed".
- `docs/modules/ticket/assignment/flow.md:155`: "The activity log writes one `UPDATE` row after the commit, with the three new values in its text. No history table exists for settings: the activity log is the record."
- `docs/plans/2026-12-16-ticket-assignment.md` task T19 Verification: "the activity log writes `UPDATE` after a save".
A change would alter an approved rule, so it goes to the user first (L022, `review-loop.md` step 4). The cost of the current behavior is low: a save that repeats the stored values writes one extra activity row with the actor and the values, which is a faithful record that an IT Admin saved the setting. The PUT has no version and the last write wins (api.md → Default hours), so the activity log is the only record of who saved and when. The S02 rule asks for a log row on every mutating handler. If the user wants the no-op case skipped, the fix is a change of api.md, flow.md, and T19 Verification, then a comparison inside the transaction of `saveTargetDefaults` with a test.

## Outcome of the round

Only one low finding was open, and the author rejected it. Per `review-loop.md` step 6, a round with only low findings open counts as `APPROVED`. The loop ends after round 1. No fix commit follows, so the reviewed commit stays 87bb4b4 for the code. A later commit adds only this record, which keeps the review valid (`prompt-review.md` rule 4).

## Accepted risks (open low findings)

- F1 (low): a `PUT /target-defaults` with unchanged values writes one extra `UPDATE` activity row. Rejected as a change, accepted as behavior, because the approved docs require it.

## Candidate lessons

1. A reviewer finding can contradict a row of the approved module docs. Check the finding against `api.md` and `flow.md` before you accept it, and name the rows in the disposition.
2. A hand-thrown `AppError(..., 500, ...)` skips the log of `errorHandler`; a plain `Error` is logged. Found by the author in the security gate (F1 of the security evidence), not by the reviewer.
3. A held-lock race helper (`raceOnHeldLock`) turns a vacuous parallel test into a deterministic one. Removing `FOR UPDATE` made 4 tests fail.

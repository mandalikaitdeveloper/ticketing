# Review: ticket-reply-attachment — DESIGN r13

Reviewed commit: `67c2845` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r13.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan ronde 12 menyamakan hasil replay pada jalur cepat, transaksi, dan P2002. Namun, batas retry enqueue sweep masih membuat jaminan waktu pembersihan terlalu kuat.

Findings:
- id: F1
  severity: medium
  rule: J03, J09
  path: docs/modules/ticket/reply/flow.md:234; docs/architecture/0014-attachment-storage-and-delivery.md:73
  evidence: Jika enqueue tetap gagal setelah retry, siklus baru lanjut pada jadwal harian. Kegagalan yang sama dapat berulang, sehingga sweep bisa tertunda lebih dari satu hari; klaim “at most 2 days … plus one day” di ADR tidak menetapkan batas bila kegagalan berulang. Itu juga membatasi klaim flow bahwa orphan diperiksa paling lambat dua hari.
  fix: Selaraskan jaminan waktu dengan kondisi kegagalan berulang, atau tetapkan mekanisme retry dan pemulihan yang menjamin batas waktu. Perbarui AC65 dan ADR 0014 agar memakai kondisi yang sama.

Coverage: Membandingkan disposisi r1–r12 dan delta `fe4385d..HEAD`; meninjau ulang BR/AC, sumber elemen UI, API, data, flow, Delta, ADR 0014, replay, multipart, scope Requester, upload dan cleanup, presigned link, tombstone, serta aturan repo.

Limitations: Tidak menjalankan tes atau memeriksa implementasi, sesuai batas review DESIGN read-only.

## Dispositions (author)

Fixed in `c0fabe6`:

- F1 accepted: every sweep time bound is one conditional statement: while Redis and the queue accept jobs, a cycle finishes the same day and an orphan is checked at most 2 days after its creation; when the next-job enqueue fails after its retries, the job logs an error with the saved cursor and later daily runs retry from it, so the bound extends by the days the queue stays down; orphans stay unreachable, so the delay affects storage cost only (`flow.md`, ADR 0014, AC65).

Result: REVISE at `67c2845`; round 14 checks the fix (cap lifted by the user).

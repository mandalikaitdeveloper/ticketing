# Review: ticket-reply-attachment — DESIGN r9

Reviewed commit: `e1474a7` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r9.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan round 8 sudah masuk, termasuk sweep berantai dan hitungan enam variabel. Satu konflik baru antara jaminan BR12 dan mekanisme cleanup masih terbuka.

Findings:
- id: F1
  severity: medium
  rule: S06
  path: docs/modules/ticket/reply/flow.md:107-108; docs/modules/ticket/reply/README.md:182
  evidence: BR12 mensyaratkan kegagalan setelah upload meninggalkan “no stored file.” Namun flow hanya mengantrekan penghapusan saat penghapusan langsung gagal, lalu mengakui objek masih ada sampai cleanup job berjalan. Crash sebelum transaksi juga meninggalkan objek yang baru ditemukan sweep harian. Jadi respons gagal dapat selesai sementara file tetap tersimpan.
  fix: Selaraskan BR12 dan AC22/AC31 dengan perilaku cleanup tertunda yang diterima, atau ubah alur agar file terhapus sebelum respons gagal diberikan.

Coverage: Saya memeriksa delta `54b94fa..HEAD`, disposisi round 1–8, target S3, relasi BR/AC dan elemen UI, kontrak serta caller S2 melalui Delta, akses Requester, multipart, validasi, transaksi dan lock, idempotensi, upload dan cleanup, link presigned, tombstone, data, SOP, ADR 0014, dan aturan desain yang disebutkan.

Limitations: Saya tidak menjalankan tes atau memeriksa implementasi karena tahap DESIGN, sandbox read-only, dan larangan eksplisit.

## Dispositions (author)

Fixed in `de74548`:

- F1 accepted: BR12 now reads: a failed write keeps no ticket, reply, or attachment row; its uploaded objects are deleted at once; when that delete fails or the process stops, `storage_cleanup` or the daily sweep removes them later; no row points to such an object, so it cannot be opened. A sweep of the feature folder and ADR 0014 aligned every other promise of immediate removal: AC22, AC31, AC51, AB12, AB13, weak point 15, `flow.md` Post step 5, ADR 0014 decision 3. Refusals before any put (AC24–AC27, AC29, AB3) keep "nothing stored".

Result: REVISE at `e1474a7`; round 10 checks the fix (cap lifted by the user).

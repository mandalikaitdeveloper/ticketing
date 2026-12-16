# Review: ticket-reply-attachment — DESIGN r5

Reviewed commit: `b60e507` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r5.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Disposisi r1–r4 sudah diterapkan, termasuk penjelasan batas sweep pada r5. Namun ada inkonsistensi yang masih membuat desain tidak memenuhi aturan penghapusan dan pengiriman file.

Findings:
- id: F1
  severity: high
  rule: BR26, S19, ADR 0014
  path: docs/modules/ticket/reply/flow.md:149-150; docs/modules/ticket/reply/README.md:196
  evidence: BR26 menyatakan file dihapus dari storage. Jika penghapusan gagal, alur hanya mencatat `storage_cleanup` dan menjawab 200; job mengulang tiap 15 menit, sementara `storage_cleanup` menyimpan key yang dapat dipakai mengakses objek. Dengan demikian, file yang sudah ditandai terhapus dapat tetap tersimpan dan terjangkau. ADR 0014 juga menerima bahwa link lama tetap berfungsi sampai link kedaluwarsa atau objek terhapus, bertentangan dengan janji BR26.
  fix: Selaraskan BR26 dengan perilaku kegagalan yang diterima, atau tetapkan mekanisme yang menjamin objek tidak dapat diakses setelah delete menjawab sukses; perbarui alur, kriteria penerimaan, dan ADR sesuai kebijakan itu.

- id: F2
  severity: medium
  rule: S05, BR18, BR19
  path: docs/modules/ticket/reply/api.md:47, 49; docs/modules/ticket/reply/flow.md:190
  evidence: Endpoint link mengembalikan `url` dan `expires_at`, lalu alur menetapkan `Cache-Control: no-store` hanya pada jawaban endpoint API. File dibuka lewat navigasi langsung ke presigned URL S3; desain tidak menetapkan cache policy untuk jawaban objek dari S3. Karena itu, `no-store` pada respons API tidak mencegah respons file disimpan cache, padahal akses diharuskan diperiksa pada setiap view atau download.
  fix: Tetapkan kebijakan cache pada respons objek S3 dan pastikan sesuai akses berulang melalui pemeriksaan aplikasi; jika storage tidak dapat memberi kebijakan tersebut, jelaskan batasnya dan selaraskan BR18/BR19 serta kriteria penerimaan.

Coverage: Saya membaca disposisi r1–r4, delta `a8e10e4..HEAD`, seluruh target S3, requirement/AC, UI/API/data/flow, ADR 0014, Delta, dan aturan yang disebutkan. Saya meninjau kepemilikan, validasi multipart, batas ukuran, transaksi, idempotensi, upload dan cleanup, link, tombstone, retensi, serta klaim sweep.

Limitations: Saya tidak menjalankan tes atau memeriksa implementasi karena review ini read-only dan tahap DESIGN.

## Dispositions (author)

Fixed in `99c7e9c`:

- F1 accepted: BR26 now matches A14 and AB19: the item reads as deleted at once and no new link is issued; the object leaves storage in the delete or, when that fails, through the cleanup job; a link issued before the delete works at most until the erase. `storage_cleanup` holds keys only; a key grants no access because the bucket is private (`data.md`, ADR 0014).
- F2 accepted: the presigned GET forces `response-cache-control: private, no-store` (S3 GetObject override), in BR19, `api.md`, `flow.md`, ADR 0014 decision 5, AC37, AC58. Marked [Likely] until the plan proves the Bun presign override against the test bucket.

Result: REVISE at `b60e507` with the review cap reached. Both findings are fixed; the user decides whether the DESIGN review closes (orchestrator stop rule).

User decision (2026-12-16): lift the review cap for the S3 DESIGN review and continue until APPROVED ("sampe approved").

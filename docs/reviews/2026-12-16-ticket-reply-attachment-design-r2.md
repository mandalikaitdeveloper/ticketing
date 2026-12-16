# Review: ticket-reply-attachment — DESIGN r2

Reviewed commit: `a551a4a` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r2.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan temuan r1 sudah masuk, termasuk pemeriksaan kepemilikan, koordinasi link dengan delete, dan retensi log. Namun alur idempotensi belum mencegah unggahan duplikat saat replay paralel.

Findings:
- id: F1
  severity: high
  rule: S11, D13
  path: docs/modules/ticket/reply/flow.md:78-86, 103-105
  evidence: Pada replay paralel, kedua request dapat lolos pemeriksaan kunci sebelum salah satunya menyimpan hasil. Keduanya lalu mengunggah objek ke storage sebelum transaksi; request yang kalah baru mendeteksi P2002 dan menghapus objeknya. Jika penghapusan itu gagal, objek yatim tertinggal. AB12 menyebut objek harus dihapus atau dicatat, tetapi flow hanya mengatakan kegagalan penghapusan dicatat dan tidak menetapkan mekanisme pembersihan atau inventaris untuk objek yatim tersebut.
  fix: Tetapkan cara menangani objek yatim ketika pembersihan replay gagal, termasuk pencatatan yang cukup agar objek dapat ditemukan dan dibersihkan.

Coverage: Saya meninjau catatan r1 dan disposition-nya, delta `ac3e448..HEAD`, seluruh target desain, keselarasan BR/AC/UI/API/data/flow, idempotensi, upload dan penyimpanan, link, penghapusan, Delta, ADR 0014, serta aturan desain dan dokumentasi.  
Limitations: Saya tidak menjalankan tes atau memeriksa implementasi, sesuai batas review DESIGN read-only.

## Dispositions (author)

Fixed in `a55f51c`:

- F1 accepted: new inventory table `storage_cleanup` (object key, reason `orphan_upload` | `deleted_item`, attempts, last_error). A failed object delete after a lost replay, a failed write, or an item delete inserts one row in its own short write. The 15-minute scheduler (D2) deletes the object, then the row; after 10 attempts it logs an error and keeps the row. The crash case (process dies between `putObject` and the transaction) is covered by a daily sweep at 02:00 Asia/Jakarta of keys older than 1 day with no attachment row. `storage_deleted_at` is removed. AB12, AC64, ADR 0014.

Result: REVISE at `a551a4a`; round 3 checks the fix.

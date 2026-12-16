# Review: ticket-reply-attachment — DESIGN r8

Reviewed commit: `54b94fa` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r8.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan round 7 sudah masuk: batas body diterapkan sebelum parsing, dan klaim sweep kini menyebut prasyarat kapasitas. Namun, masih ada celah pada progres sweep saat laju unggahan melampaui kapasitas serta ketidaksesuaian jumlah variabel konfigurasi storage.

Findings:
- id: F1
  severity: medium
  rule: J03
  path: docs/modules/ticket/reply/flow.md:219
  evidence: Sweep memproses maksimal 10.000 key per hari dan hanya memperingatkan ops jika siklus memerlukan lebih dari 7 run. Jika jumlah key baru per hari melampaui kapasitas sweep, cursor dapat terus tertinggal dan listing tidak pernah kembali ke awal. Akibatnya, orphan yang dilewati tidak dijamin ditemukan dalam dua siklus, meski teks membatasi jaminan pada laju di bawah kapasitas.
  fix: Tetapkan respons operasional yang menjamin progres saat kapasitas terlampaui, misalnya hentikan klaim dua siklus dan tetapkan batas backlog serta kebijakan peningkatan frekuensi atau kapasitas sebelum backlog tumbuh tanpa batas.

- id: F2
  severity: low
  rule: -
  path: docs/architecture/0014-attachment-storage-and-delivery.md:71
  evidence: Keputusan ADR menetapkan enam variabel storage, termasuk `S3_PRESIGNED_TTL_SEC` pada baris 25–27, tetapi konsekuensi menyatakan lingkungan memerlukan lima variabel storage.
  fix: Ubah “five storage variables” menjadi “six storage variables”.

Coverage: Saya meninjau diff `8b10174..HEAD`, disposisi r1–r7, seluruh dokumen target, kecocokan BR/AC dan sumber elemen UI, kontrak S2, alur multipart, akses, transaksi, idempotensi, upload, delivery, delete, cleanup, ADR, dan Delta.  
Limitations: Saya tidak menjalankan tes atau memeriksa implementasi sesuai batas review DESIGN read-only.

## Dispositions (author)

Fixed in `141db3e`:

- F1 accepted: a sweep job reads at most 10 pages, then enqueues its own next job (jobId from a hash of the cursor) until the listing ends; a Redis `SET NX EX` lock keeps one sweep at a time. A cycle finishes the same day whatever the volume; an orphan is checked at most 2 days after its creation. The capacity precondition and the 7-run warning are gone (`flow.md`, ADR 0014, AC65).
- F2 accepted: ADR 0014 Consequences says "six storage variables".

Result: REVISE at `54b94fa`; round 9 checks the fixes (cap lifted by the user).

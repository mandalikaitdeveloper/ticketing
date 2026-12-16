# Review: ticket-reply-attachment — DESIGN r12

Reviewed commit: `fe4385d` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r12.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan urutan pemeriksaan dalam transaksi pada r11 sudah diterapkan. Masih ada dua celah desain: idempotensi saat dua post dengan kunci sama berjalan bersamaan, dan batas sweep yang diklaim tanpa batas.

Findings:
- id: F1
  severity: high
  rule: S11, D13
  path: docs/modules/ticket/reply/flow.md:78-96, 103-109
  evidence: Replay cepat mengembalikan hasil sebelum validasi versi/status dan sebelum pemeriksaan file. Dua request paralel dengan kunci sama dapat sama-sama lolos replay dan mengunggah objek sebelum transaksi. Jika request kedua menemukan hasil pemenang di dalam transaksi, flow menyatakan objeknya dihapus lalu replay dikembalikan; tetapi jika hash berbeda, bagian ini tidak menetapkan respons `IDEMPOTENCY_CONFLICT`. AC16 dan AB6 mensyaratkan konflik untuk konten berbeda. Selain itu, flow menyebut P2002 sebagai replay tanpa menyebut perbandingan hash; `data.md:125` memastikan kunci unik per pengirim, bukan per tiket.
  fix: Tetapkan hasil replay yang sama untuk semua jalur, termasuk hasil hash berbeda sebagai 409. Bandingkan hash pada replay dalam transaksi dan setelah P2002; hapus objek request yang kalah untuk kedua hasil.

- id: F2
  severity: medium
  rule: J03, J09
  path: docs/modules/ticket/reply/flow.md:221-227; docs/architecture/0014-attachment-storage-and-delivery.md:73
  evidence: Flow menjamin siklus sweep selesai pada hari yang sama “whatever the volume”, tetapi batas halaman dan ukuran halaman dapat dikonfigurasi tanpa batas atau nilai maksimum. Untuk bucket yang melebihi kapasitas tersebut, pekerjaan tidak dapat menyelesaikan listing dalam satu hari, sehingga klaim siklus selesai dan pemeriksaan orphan dalam dua hari tidak dijamin. Kunci berikutnya juga bergantung pada enqueue berhasil; saat gagal, flow menunggu run harian berikutnya.
  fix: Nyatakan batas kapasitas dan kondisi jaminan, atau tetapkan paginasi berkelanjutan yang menjamin progres dan retry enqueue sebelum run harian berikutnya. Selaraskan AC65 dan ADR 0014.

Coverage: Memeriksa disposisi r1–r11, delta `4988e10..HEAD`, target README/UI/API/data/flow dan ADR 0014; menelusuri BR/AC dan sumber elemen UI, gate Requester, multipart dan batas body, upload serta cleanup, presigned link, penghapusan bertanda, idempotensi, perubahan kontrak S2 dan caller, invariants data, Delta, serta aturan repo.

Limitations: Tidak menjalankan tes atau memeriksa implementasi, sesuai batas review DESIGN read-only.

## Dispositions (author)

Fixed in `ebc356a`:

- F1 accepted: one "Replay rule" for every path (fast path, in-lock lookup, P2002): same person and key → compare the stored hash and ticket; same hash and same ticket → 200 replay with the current state; otherwise 409 `IDEMPOTENCY_CONFLICT`. A losing request deletes its uploaded objects in both outcomes, with the `storage_cleanup` fallback. AC16, AB6 aligned.
- F2 accepted: the next sweep job is enqueued with BullMQ retry (5 attempts, exponential backoff); a cycle finishes the same day unless that enqueue still fails, then it resumes at the next daily run. Page size and count are tuning values, not caps (`flow.md`, ADR 0014, AC65).

Result: REVISE at `fe4385d`; round 13 checks the fixes (cap lifted by the user).

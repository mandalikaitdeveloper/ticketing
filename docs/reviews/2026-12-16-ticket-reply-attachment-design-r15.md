# Review: ticket-reply-attachment — DESIGN r15

Reviewed commit: `9413c09` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r15.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Disposisi r14 menutup temuan sebelumnya: flow secara eksplisit menjelaskan key yang muncul di belakang cursor, dan jaminannya hanya berlaku untuk key yang ada selama satu siklus penuh. Ada dua celah desain lain yang masih terbuka pada upload paralel dan konsistensi model data.

Findings:
- id: F1
  severity: high
  rule: S06, S22
  path: docs/modules/ticket/reply/flow.md:102-105
  evidence: Flow mem-parsing seluruh multipart di langkah 1, lalu baru memeriksa ukuran file di langkah 4. Batas `bodyLimit` hanya membatasi total body. File tunggal yang melebihi 5 MiB tetapi total body masih di bawah 16 MiB sudah dibaca penuh sebelum ditolak 413. Ini membuat klaim di api.md:78 bahwa satu file yang terlalu besar menghasilkan 413 tidak memiliki mekanisme sebelum parser mengonsumsi file tersebut.
  fix: Tetapkan cara membatasi ukuran file saat multipart dibaca, atau sesuaikan status dan jaminan batas per-file agar cocok dengan pemeriksaan setelah parse.

- id: F2
  severity: medium
  rule: D13
  path: docs/modules/ticket/reply/data.md:55, 59
  evidence: `@@unique([reply_id, position])` tidak membatasi tiga file per reply saat `reply_id` null, dan tidak menetapkan jumlah maksimum tiga baris ketika reply berisi lebih dari tiga file. CHECK `position BETWEEN 1 AND 3` hanya membatasi nilai posisi; beberapa baris dapat memakai posisi berbeda atau duplikat jika batas unik tidak berlaku. Pernyataan bahwa indeks memberi batas atas tiga file di data.md:124 tidak benar untuk file reply.
  fix: Tetapkan kendala yang menjamin maksimal tiga file per reply, termasuk aturan unik posisi dan penanganan `reply_id` null; atau jangan klaim batas database yang tidak dijamin.

Coverage: Menilai delta `04c8995..HEAD`, disposisi r1–r14, seluruh target README/UI/API/data/flow/ADR 0014, cakupan BR/AC dan sumber elemen UI, scope Requester, multipart, upload, transaksi dan lock, idempotensi, storage cleanup, presigned delivery, tombstone, perubahan kontrak S2 dan callers melalui Delta, serta aturan repo. Disposisi r14 diterima: flow.md:234 menyebut key yang ditulis di belakang cursor dilewati hingga siklus berikutnya dan membatasi jaminan pada key yang ada selama satu siklus penuh.

Limitations: Tidak menjalankan tes atau memeriksa implementasi, sesuai instruksi review DESIGN read-only.

## Dispositions (author)

Fixed in `c8b99fb`:

- F1 accepted (wording): `bodyLimit` (16 MiB) bounds what the parser reads; a single file over 5 MiB inside that bound is read, then refused with 413 after the parse and before any storage put (`flow.md` Post step 4, `api.md` file-limit bullet and line 78). No mechanism change.
- F2 accepted: `UNIQUE (reply_id, position)` bounds reply files; the partial unique index `ticket_attachments_create_position_key` on `(ticket_number, position) WHERE reply_id IS NULL` (hand SQL, `migrate diff` drift check) bounds create files; with `CHECK position BETWEEN 1 AND 3` each create and each reply holds at most 3 rows (`data.md:124`, migration notes).

Result: REVISE at `9413c09`; round 16 checks the fixes (cap lifted by the user).

# Review: ticket-reply-attachment — DESIGN r7

Reviewed commit: `8b10174` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r7.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Temuan r6 sudah diperbaiki; dialog kini menjelaskan bahwa lampiran hilang dari tiket dan tidak bisa dibuka lagi. Namun desain masih mengandung celah pada batas upload dan jaminan cleanup sweep.

Findings:
- id: F1
  severity: medium
  rule: S06, S22
  path: docs/modules/ticket/reply/flow.md:53,62
  evidence: Batas 16 MiB diterapkan setelah controller mem-parsing multipart (`flow.md` langkah 1), tetapi teks menyatakan body di atas batas ditolak sebelum parsing. Pemeriksaan `bodyLimit` setelah `parseBody` tidak mencegah parser membaca body besar terlebih dahulu.
  fix: Tetapkan middleware body limit sebelum parsing multipart dan jelaskan alur itu; jika ukuran perlu diperiksa sebelum parsing, gunakan mekanisme yang benar-benar melakukannya.

- id: F2
  severity: medium
  rule: J03
  path: docs/modules/ticket/reply/flow.md:218
  evidence: Klaim setiap orphan ditemukan dalam dua siklus tidak berlaku untuk jumlah objek yang terus bertambah. Dengan lebih dari 10.000 key baru per hari, cursor dapat terus tertinggal dan siklus listing tidak pernah selesai untuk kembali ke awal.
  fix: Tetapkan kebijakan progres saat laju penambahan melampaui kapasitas sweep, atau ubah klaim jaminan agar menyebut prasyarat laju dan batasnya.

Coverage: Saya memeriksa disposisi r1–r6, diff sejak `8372b0f`, semua target desain, cakupan BR/AC dan sumber elemen UI, kontrak S2 dan ADR 0013, alur multipart, hak akses, transaksi, idempotensi, delete, link, cleanup, Delta, dan aturan yang disebutkan.  
Limitations: Tidak menjalankan tes atau memeriksa implementasi karena review DESIGN ini read-only dan tes dilarang.

## Dispositions (author)

Fixed in `a546aae`:

- F1 accepted: the two upload routes mount Hono `bodyLimit` before `validate` and `parseBody`; a body over 16 MiB gets 413 while it streams. The per-file 5 MiB and the 3-file count are checked after the parse (`flow.md` order-of-checks row 0).
- F2 accepted: the two-cycle guarantee holds while new attachment keys per day stay below the sweep capacity (10,000 keys per daily run; expected volume [Guessing] far below); a cycle over 7 runs logs a warning and ops raise the config values (`flow.md`, ADR 0014, AC65).

Result: REVISE at `8b10174`; round 8 checks the fixes (cap lifted by the user).

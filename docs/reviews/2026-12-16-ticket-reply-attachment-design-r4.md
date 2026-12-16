# Review: ticket-reply-attachment — DESIGN r4

Reviewed commit: `a8e10e4` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r4.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan pagination sweep menangani daftar yang stabil, tetapi tidak menjamin objek yatim terlewat akan ditemukan saat daftar berubah di antara run. Catatan round sebelumnya yang lain sudah diperbaiki atau tidak muncul lagi.

Findings:
- id: F1
  severity: medium
  rule: J03
  path: docs/modules/ticket/reply/flow.md:218
  evidence: Cursor menyimpan token lanjutan antar-run, tetapi tidak menetapkan cara menangani perubahan urutan daftar selama satu siklus. Jika objek baru masuk sebelum cursor, lalu bergeser ke belakang cursor saat listing berlanjut, objek itu dapat tidak diperiksa pada siklus tersebut. Kalimat “every key is checked once” hanya berlaku untuk daftar yang stabil.
  fix: Tentukan cara sweep menjamin progres saat daftar berubah, misalnya dengan memulai siklus baru dari awal secara periodik dan menjelaskan batas jaminannya. Selaraskan klaim di ADR 0014 dan AC65.

Coverage: Saya membaca catatan review r1–r3 dan disposisinya, diff `b5f892a..HEAD`, seluruh dokumen target, Delta, serta keselarasan requirement/AC/UI/API/data/flow, upload, idempotensi, link, delete, cleanup, ADR, dan aturan repo yang disebutkan.

Limitations: Tidak menjalankan tes atau memeriksa implementasi karena review ini terbatas pada desain dan sandbox read-only.

## Dispositions (author)

Fixed in `953a203`:

- F1 accepted (wording): `ListObjectsV2` returns keys in UTF-8 binary order; a key written behind the cursor is skipped in that cycle and checked in the next, because each cycle starts at the first key. The guarantee now reads: every key that exists for a whole cycle is checked in that cycle; any orphan is checked within two cycles (`flow.md` "Sweep cursor", ADR 0014 Consequences, AC65).

Result: REVISE at `a8e10e4`; round 5 (the cap) checks the fix.

# Review: ticket-reply-attachment — DESIGN r3

Reviewed commit: `b5f892a` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r3.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan replay paralel menambahkan inventaris dan sweep untuk objek yatim, tetapi desain sweep belum menjamin semua objek akan ditemukan. Batas 1000 objek tanpa pagination dapat melewatkan objek yatim secara permanen.

Findings:
- id: F1
  severity: medium
  rule: J03
  path: docs/modules/ticket/reply/flow.md:217
  evidence: Sweep hanya memeriksa paling banyak 1000 objek per hari dan menyatakan continuation token sebagai perubahan kemudian (baris 222). Jika prefix berisi lebih dari 1000 objek, objek yatim setelah batas itu tidak pernah diperiksa. Ini bertentangan dengan tujuan cleanup untuk menemukan objek sisa setelah crash.
  fix: Iterasikan hasil `ListBucket` dengan continuation token sampai seluruh prefix diperiksa, dengan batas kerja per run yang tetap menjamin progres ke halaman berikutnya.

Coverage: Saya membaca disposisi ronde 1 dan 2, delta `a551a4a..HEAD`, seluruh dokumen target, serta kecocokan BR/AC, UI/API/data/flow, upload, idempotensi, link, penghapusan, cleanup, ADR 0014, Delta, dan aturan repo yang relevan.  
Limitations: Saya tidak menjalankan tes atau memeriksa implementasi karena batas review DESIGN read-only.

## Dispositions (author)

Fixed in `c6680c7`:

- F1 accepted: the sweep pages through `ListObjectsV2` with the continuation token, at most 10 pages of 1000 keys per run. The next token is kept in a Redis key with no TTL (read and written by a `src/lib/` helper, J07); each run resumes from it and deletes it at the end of the listing, so every key is checked once per cycle of `ceil(keys / 10,000)` runs. AC65.

Result: REVISE at `b5f892a`; round 4 checks the fix.

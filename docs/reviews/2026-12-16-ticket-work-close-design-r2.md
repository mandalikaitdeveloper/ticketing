# Review: ticket-work-close — DESIGN r2

Reviewed commit: `a5bbdc2` · Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium` (roster 2026-12-16), `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`), positions SA and ARC (Mikael) · Prompt: `/tmp/ticket-work-close/review/design-r2.spec.txt` · Delta: `0632c6e..a5bbdc2`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: **[Certain]** F1 sudah diperbaiki: aturan data dan ADR menyatakan T15 mengosongkan `waiting_since` dalam `UPDATE` yang sama. Namun, ada cacat medium di urutan replay T10: permintaan lama yang diputar ulang setelah tiket berubah status bisa mendapat konflik, bukan hasil replay yang dijanjikan.

Findings:
- id: F2
  severity: medium
  rule: S3 idempotency / ADR 0014
  path: docs/modules/ticket/work/flow.md:64-82
  evidence: Langkah pemeriksaan menetapkan scope pada status tiket saat ini sebelum replay; pemeriksaan yang sama diulang setelah row lock. Skenario: jawaban T10 berhasil, lalu tiket kembali `waiting_requester` setelah T9 baru; retry dengan kunci T10 lama lolos scope, tetapi replay lookup menemukan entri lama. Sebaliknya, bila tiket sudah `in_progress` atau `resolved`, urutan yang tertulis dapat memvalidasi status saat ini sebelum mengenali replay. Ini bertentangan dengan aturan replay S3 yang mengembalikan hasil lama untuk permintaan identik.
  fix: Definisikan replay sebagai pemeriksaan idempotensi yang berjalan sebelum validasi versi dan transisi status untuk post teks, termasuk cabang T10; tetap periksa otorisasi dan scope sesuai kontrak S3.

Coverage: **[Certain]** Saya memeriksa delta dan F1, keenam file target, contoh tanggal dan hari kerja, permission matrix untuk Eka, A2, dan `is_system`, gate dan actor kinds, urutan validator, T10 dan replay, CHECK serta daftar writer/fixture, kontrak Prisma dan shared, serta Consumer rule UI/API. Contoh hari kerja yang ditinjau konsisten: 11 Jan 2027 adalah Senin; AC51, AC52, dan AC54 menghitung lima hari kerja dengan hasil yang dinyatakan.

Limitations: Saya tidak menjalankan tes atau mengubah file, sesuai instruksi. Kontrak dan skema implementasi yang ada masih berada pada versi sebelum S6; pemeriksaan ini menilai konsistensi desain terhadapnya.
## Dispositions (author)

- F1 of r1: confirmed fixed by the reviewer.
- F2 (medium): accepted as a clarification. [Certain] `flow.md` → Order of checks already put the replay (step 3) before the version (4), the validator (5), and the grace check (6). The text of "Answer (T10) inside the reply post" said "after the checks" without naming the replay, so it could be read as a status check first. The fix: step 1 says that the scope reads the requester or the assignee and never the status; a new paragraph says that a replay returns at step 3 and never reaches the version, the validator, the grace check, or the T10 branch, with the three retry cases of the scenario; the T10 section says that it runs only for a first post. Fixed in the commit that adds this record.

Candidate lesson: none. The order was right; one section restated the condition without the replay.

# PLAN review r2 — ticket-kanban

- Reviewed commit: `06ef1c9b1f5409d7f30cc551aa31d729b7630ad0` (delta `063b1b84..06ef1c9b -- docs/plans docs/modules`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Prompt: `/tmp/ticket-kanban/plan-r2.txt`; raw output `/tmp/ticket-kanban/plan-r2.out`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Rencana belum bisa memenuhi target push pertama karena merge BE menunggu hand-off FE, yang dijadwalkan untuk sesi berikutnya. Matriks error, tes audit, dan pembagian tugas QA juga masih memerlukan koreksi.

Findings:
- id: F7
  severity: medium
  rule: L062
  path: docs/plans/2026-12-25-ticket-kanban.md:105
  evidence: N6 mewariskan `422 body` dari `POST /board` ke kedua `DELETE`. Kontrak API menetapkan kedua `DELETE` tanpa body dan memvalidasi UUID pada path. N6 juga belum menyatakan bahwa setiap write yang sukses mengembalikan bentuk jawaban yang sama dengan `GET`.
  fix: Pisahkan validasi param dari validasi body. Cantumkan 422 untuk UUID yang tidak valid pada setiap route terkait. Nyatakan bentuk jawaban sukses bersama untuk seluruh write.

- id: F9
  severity: medium
  rule: BR21
  path: docs/plans/2026-12-25-ticket-kanban.md:57
  evidence: T9 menguji done tanpa perubahan di tingkat service. T10 menempatkan controller dan pengujian activity log pada tingkat route, lalu meminta satu baris log per write. Tes service tidak akan menangkap controller yang mencatat log untuk operasi tanpa perubahan.
  fix: Tambahkan tes route yang memastikan operasi done tanpa perubahan mengembalikan 200 dan papan yang sama. Pastikan operasi itu tidak menambah baris activity log.

- id: F17
  severity: medium
  rule: docs/team.md:310
  path: docs/plans/2026-12-25-ticket-kanban.md:36
  evidence: Ringkasan posisi memberi ARC T18–T21 dan memberi QA T22–T25. Tabel tugas memberi T21 kepada QA. T21 menjalankan gate penuh, yang menurut aturan hand-off hanya boleh dijalankan QA.
  fix: Tetapkan T18–T20 untuk ARC dan T21–T25 untuk QA di ringkasan posisi. Nyatakan bahwa T21 harus lulus sebelum black box dan white box.

- id: F18
  severity: low
  rule: T02
  path: docs/plans/2026-12-25-ticket-kanban.md:58
  evidence: T10 memperbaiki placeholder UUID melalui `urlOf`. Pembantu `call` di `apps/api/src/test/ticket/route-keys.route.test.ts:30–31` tidak mengirim body. Pada route yang mewajibkan JSON, 422 masih dapat muncul sebelum service.
  fix: Gunakan body valid dan periksa hasil service pada kasus dengan key sah yang dimaksudkan mencapai service. Pertahankan tes guard sebagai pemeriksaan terpisah.

- id: F19
  severity: medium
  rule: "-"
  path: docs/plans/2026-12-25-ticket-kanban.md:66
  evidence: Sesi pertama harus mendorong `feature/ticket-kanban` dengan hasil BE. T13 hanya menyiapkan branch BE. T18 adalah satu-satunya langkah merge dan menunggu T17, sedangkan FE dijadwalkan setelah sesi pertama.
  fix: Jadwalkan merge BE oleh ARC setelah T13 dan sebelum push pertama. Jadwalkan merge FE secara terpisah. Jalankan parity ketat dan tetapkan status `built` setelah kedua merge.

- id: F20
  severity: medium
  rule: L144
  path: docs/plans/2026-12-25-ticket-kanban.md:55
  evidence: T7 meminta tes migrasi gagal dulu pada database tanpa migrasi papan. T4 sudah mewajibkan reset yang merujuk ketiga tabel papan. Pada database tanpa tabel itu, reset dapat gagal sebelum tes mencapai assertion constraint.
  fix: Jalankan pemeriksaan awal pada database `_test` dengan skema yang memungkinkan reset. Pastikan kegagalan awal berasal dari assertion constraint yang sedang diuji.

- id: F21
  severity: medium
  rule: "-"
  path: docs/plans/2026-12-25-ticket-kanban.md:160
  evidence: Delta mengganti satu pasangan indeks Redis yang tersedia dengan pernyataan bahwa host tidak punya indeks kosong. Kalimat yang sama masih meminta BE memakai ulang slot setelah contract, tetapi tidak menetapkan slot yang akan tersedia. Tes API memerlukan `REDIS_DB` yang terisolasi.
  fix: Tetapkan sumber Redis yang terisolasi untuk tes yang memerlukannya, beserta waktu alih pakai jika slot dipakai ulang. Jadikan ketersediaannya syarat sebelum tes tersebut dijalankan.

- id: F22
  severity: low
  rule: docs/team.md:309
  path: docs/plans/2026-12-25-ticket-kanban.md:66
  evidence: BE dan FE masing-masing menambah baris pada ledger yang sama dari contract SHA yang sama. T18 mencantumkan kedua perintah merge tanpa langkah untuk mempertahankan kedua rangkaian baris jika penambahan di akhir tabel berkonflik.
  fix: Tambahkan langkah rekonsiliasi ledger pada merge kedua. Verifikasi bahwa seluruh baris kedua track tetap ada sebelum ARC mencatat hand-off.

Coverage: Saya memeriksa delta API, flow, UI, dan plan, termasuk Tasks, N1–N8, Ownership, serta aturan hand-off. Saya mencocokkan seluruh disposisi F1–F18. F7, F9, F17, dan F18 masih terbuka. Empat file sumber yang disebutkan digunakan untuk mengonfirmasi perbaikan terkait.

Limitations: Review ini statis dan terikat pada delta yang diberikan. SHA tidak diverifikasi melalui Git. Tidak ada file yang diubah dan tidak ada tes, migrasi, atau gate yang dijalankan.

## Dispositions (author)

All accepted.

- F7 medium — N6: the body 422 does not apply to the two `DELETE` routes; every `:column_id` / `:card_id` route answers 422 for a non-UUID param; every successful write answers the `GET /board` shape.
- F9 medium — T10: a route test proves the done-mark no-op answers 200 with the same board and adds no log row (the controller logs only a change).
- F17 medium — Per position: ARC T4–T6, T26, T18–T20; QA T21–T25; T22 and T23 start after T21 passes.
- F18 low — T10 states the route-key rows prove only 401/403/"not 401, not 403"; the service cases use valid bodies in `board.route.test.ts`.
- F19 medium — new ARC task T26 merges `feature/ticket-kanban-be` after T13 and before the first push; T18 merges `fe` later, then strict parity and `built`.
- F20 medium — T7 has no RED step: the migration exists from T4, so the test verifies it against the migrated track test database.
- F21 medium — Execution Context: no free Redis index on the host (all 0–15 hold data); the O3 question sets an isolated Redis; no API test runs before it exists.
- F22 low — T18 keeps every ledger row of both tracks on a merge conflict and counts them.

# QA final review r1: ticket-kanban

Reviewed commit: `8dc1db38` · Target: diff `882d610f..8dc1db38`, the QA report, every review file of the branch · Stage: QA final review (team mode), round 1, 2026-12-28
Reviewer: Codex CLI 0.179.0, `gpt-6.2-sol`, effort medium, `codex exec -s read-only -c approval_policy=never`, `CODEX_HOME=/Users/mandalika/.codex`. Under the QA position (Mikael).

Verdict: REVISE. 0 high, 3 medium, 5 low.

## Dispositions

- F1 (medium): accepted. The two `ui.md` lines of `8dc1db38` (r3 F2, F3) go to the round 2 delta for reviewer approval.
- F2 (medium): accepted, fixed. New black box run `rerun2.mjs` on a rejected and a closed ticket: 8 card and column writes each, 409, the board the same before and after, read-only screen; create on a rejected ticket 409 (BB12).
- F3 (medium): accepted, fixed. `rerun3.mjs` holds the board row with `psql`, queues Budi then Sari on the lock, then releases (BB39).
- F4 (low): accepted, fixed. BB6, BB32 (date shift to the run date named), BB33 (mark on screen), BB34 (the AC fixture 2 of 5), BB44 (state before and after).
- F5 (low): accepted, fixed. BB46 now holds 401 from the running API on all 10 board routes.
- F6 (low): accepted, fixed. WB3, WB4, WB16, WB21 point at the code and tests that prove the row.
- F7 (low): accepted, fixed. The `self-review ARC` row names `063b1b84`.
- F8 (low): accepted, fixed. The report reads `Result: DRAFT`; the result boxes stay open until the review loop ends; Q3 and Q4 are proposed accepted risks for the user decision at the end stop.

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Semua 44 AC dan 26 BR memiliki baris QA. BB12 dan BB39 belum membuktikan skenario yang diberi PASS, dan persetujuan CODE r3 terikat ke commit sebelum dua perubahan dokumen UI. Kedua catatan keamanan berstatus PASS dengan nol temuan high atau medium terbuka.

Findings:
- id: F1
  severity: medium
  rule: POLICY.md §Manual merge rule 3
  path: docs/modules/ticket/board/ui.md:208
  evidence: CODE r3 menyetujui `b59182a6`. Commit `8dc1db38` juga mengubah dua baris perilaku di `ui.md` pada baris 208 dan 210. Perubahan dokumen modul berada di luar pengecualian untuk catatan review, laporan QA, dan penambahan baris ledger.
  fix: Catat persetujuan reviewer untuk kedua perubahan `ui.md` pada `8dc1db38` melalui review delta terbatas.
- id: F2
  severity: medium
  rule: AC12
  path: docs/qa/2026-12-25-ticket-kanban.md:41
  evidence: BB12 melewatkan status `rejected`. Baris itu menguji perubahan kartu dan kolom pada `resolved`, sedangkan `closed` hanya mendapat percobaan membuat papan. Bukti jumlah kartu juga belum membuktikan bahwa isi papan dan nama kolom tetap sama.
  fix: Tambahkan bukti black box untuk perubahan kartu dan kolom pada status yang terlewat. Catat isi papan sebelum dan sesudah penolakan serta tampilan hanya baca.
- id: F3
  severity: medium
  rule: AC39
  path: docs/qa/2026-12-25-ticket-kanban.md:68
  evidence: BB39 mencatat edit Budi lalu edit Sari secara berurutan. AC39 mensyaratkan dua perubahan yang bersaing dengan urutan commit terkendali. `board-race.service.test.ts:142` membuktikan skenario itu di white box dengan `raceInOrder`.
  fix: Lengkapi BB39 dengan bukti dua permintaan yang bertumpang tindih, urutan commit yang terkendali, dan judul akhir dari penulis terakhir.
- id: F4
  severity: low
  rule: AC6, AC32–AC34, AC44
  path: docs/qa/2026-12-25-ticket-kanban.md:35
  evidence: BB6 tidak merinci pemeriksaan hitungan dan penanda. BB32 memakai kemarin dan hari ini tanpa mencatat tanggal aktual atau padanannya dengan fixture AC32. BB33 mencatat `is_late: false` tanpa hasil pemeriksaan penanda di layar. BB34 mencatat 1 dari 8 untuk skenario 2 dari 5. BB44 mencatat tiga respons 404 tanpa perbandingan keadaan sebelum dan sesudah percobaan Ana.
  fix: Lengkapi kolom Expected dan Actual dengan hasil yang diminta tiap AC. Jika fixture setara dipakai, sebutkan nilai dan alasan kesetaraannya.
- id: F5
  severity: low
  rule: docs/qa/README.md §Black box testing
  path: docs/qa/2026-12-25-ticket-kanban.md:75
  evidence: BB46 mengutip `route-keys.route.test.ts` dan perintah `bun run --cwd apps/api test`. Baris 26 menyatakan semua kasus dijalankan terhadap aplikasi yang sedang berjalan, di luar suite tes.
  fix: Lampirkan hasil HTTP 401 dari aplikasi yang sedang berjalan, atau tempatkan bukti suite di white box dan sesuaikan ringkasan eksekusi.
- id: F6
  severity: low
  rule: docs/qa/README.md §White box testing
  path: docs/qa/2026-12-25-ticket-kanban.md:85
  evidence: WB3 menunjuk komentar `scope.ts:36`, sementara pemetaan `board` ada di baris 45. WB4 menunjuk komentar `board.route.ts:22`, sementara guard ada di baris 30. WB16 menunjuk komentar opsi formulir, sementara penanda kartu dirender di `board-card.tsx:44`. WB21 menunjuk log pembuatan papan di `board.controller.ts:31`, sementara log penghapusan kartu ada di baris 97–101.
  fix: Arahkan referensi ke implementasi yang membuktikan klaim. Untuk WB21, sebutkan tes penghapusan AC38 dan tes kegagalan penulisan log Q18 di `board.route.test.ts:835` dan `:875`.
- id: F7
  severity: low
  rule: .agents/prompt-review.md §Team mode
  path: docs/plans/2026-12-25-ticket-kanban.md:184
  evidence: Baris `self-review ARC` mencatat `73b72137 → this commit`. `git blame` mengidentifikasi `063b1b84` sebagai commit yang menambahkan baris tersebut.
  fix: Cantumkan `063b1b84` secara eksplisit sebagai commit self-review ARC.
- id: F8
  severity: low
  rule: docs/qa/README.md §Findings and result
  path: docs/qa/2026-12-25-ticket-kanban.md:6
  evidence: `Result: PENDING` hanya ditetapkan untuk mode solo. Laporan tim ini masih berupa draf, tetapi kotak centang pada baris 132–133 menyatakan semua kasus lulus dan semua temuan medium ditutup. Q3 dan Q4 juga berstatus `accepted` tanpa rujukan keputusan pengguna.
  fix: Tandai laporan sebagai draf selama review. Catat status temuan dan rujukan persetujuan pengguna untuk risiko yang diterima. Tulis hasil akhir dan sign-off setelah syarat laporan tim terpenuhi.

Coverage: Memeriksa diff `882d610f..8dc1db38` pada bagian yang dirujuk QA, delta setelah `b59182a6`, laporan dan template QA, lima dokumen `ticket/board`, plan dan ledger, serta disposisi dalam 29 catatan review. AC1–AC44 dan BR1–BR26 lengkap pada tingkat baris. Spot-check kode dan tes mencakup WB1–WB11, WB13–WB19, WB21–WB23, WB26, dan WB28. SA, BE, dan FE memiliki SHA eksplisit. SHA ARC dapat ditelusuri. QA masih menunggu review ini. Bukti BE yang ditulis terlambat mendukung hasil track secara retrospektif melalui catatan T11, hasil cek track, dan CODE BE r4 pada `dfbcdcb4`. Ledger juga mencatat bahwa baris tersebut belum ada saat hand-off. Disposisi lama dan risiko yang diterima dapat ditelusuri di catatan review. Tingkat temuan historis serta status PASS BE dan FE cocok dengan catatan yang dirujuk. Tidak terlihat cacat high baru dalam bagian diff yang diperiksa.

### Coverage (owasp.md)

- Idempotency: n/a, keputusan S11 mencakup penulisan catatan kerja dan perilaku permintaan berulang.
- Race conditions: found, bukti FE mencatat F3–F5 telah diperbaiki. Bukti BE mencatat pengujian lock dan batas kapasitas.
- N+1: not found, catatan BE menjelaskan pembacaan per tabel dan FE mencatat satu GET untuk papan. Ketiadaan pengukur jumlah statement tercatat sebagai risiko rendah.
- A01 Access control / API1 / API5 / API7: found, bukti FE mencatat F3 telah diperbaiki. Bukti BE mencatat pemeriksaan guard dan cakupan data. API7 n/a karena tidak ada panggilan keluar.
- A02 Misconfiguration / API8: not found, bukti mencatat batas body dan tidak ada perubahan env, CORS, atau header.
- A03 Supply chain: n/a, perubahan ini tidak menambah atau mengganti dependensi.
- A04 Cryptography: n/a, kode token, kunci, dan rahasia tidak berubah.
- A05 Injection: found, bukti BE mencatat F1 dan F2 telah diperbaiki. Bukti FE mencatat pengujian render teks.
- A06 Insecure design / API6: not found, catatan mencakup abuse cases AB1–AB12 dan batas papan.
- A07 Authentication / API2: n/a, mekanisme sesi tidak berubah. BB46 mengutip tes 401.
- A08 Data integrity: not found, bukti mencatat constraint, pengujian perubahan paralel, dan hasil AC37.
- A09 Logging and alerting: not found, bukti mencatat log aktivitas AC38 dan perilaku saat insert log gagal pada Q18.
- A10 Exceptional conditions: found, catatan BE F1 dan FE F1–F2 menunjukkan perbaikan yang dicatat.
- API3 Object properties: not found, bukti mencatat skema input ketat, DTO respons, dan pengujian AB11.
- API4 Resource consumption: not found, bukti mencatat batas body, 10 kolom, 200 kartu, dan waktu transaksi.
- API9 Inventory: not found, 11 rute tercatat dalam dokumentasi API, tabel route key, dan Postman.
- API10 Third-party APIs: n/a, fitur tidak menambah panggilan pihak ketiga.

Limitations: Review statis. Saya tidak menjalankan tes, gate, browser, atau audit operasional. Bukti Playwright di `/tmp/kanban-e2e/` tidak tercakup dalam verifikasi commit. `team:whoami` tidak dapat menjangkau `origin/dev`, sehingga roster dibaca dari catatan tugas. Hasil tes API penuh pada code head tetap menunggu verifikasi QA sebelum sign-off.
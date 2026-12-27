# QA final review r2: ticket-kanban

Reviewed commit: `d23455ce` · Delta: `8dc1db38..d23455ce`, plus the two `ui.md` lines of `8dc1db38` · Stage: QA final review (team mode), round 2, 2026-12-28
Reviewer: Codex CLI 0.179.0, `gpt-6.2-sol`, effort medium, `codex exec -s read-only -c approval_policy=never`, `CODEX_HOME=/Users/mandalika/.codex`. Under the QA position (Mikael).

Verdict: REVISE. 0 high, 1 medium, 4 low. The reviewer approved the two `ui.md` lines (r1 F1) and judged the `final gate` ledger row honest and sufficient. r1 F6 and F7 are closed.

## Dispositions

- F2 (low): accepted, fixed. BB12 lists the steps per status: rejected and closed (8 writes each), resolved (2 writes), create (4 statuses).
- F3 (medium): accepted, fixed. `rerun4.mjs` reads `pg_blocking_pids`: Budi is blocked by the holder pid, Sari is blocked by the Budi pid, both on the board row `FOR UPDATE` of ticket 76 (BB39). The first two attempts failed on script faults (psql printed the holder pid only at the end; the Sari waiter is blocked by Budi, not by the holder); the third on an expired access token.
- F4 (low): accepted, fixed. BB6 and BB33 record status 200 and the data shape of each answer before the "not found" check.
- F5 (low): accepted, fixed. BB46 covers all 11 routes, `/done` included (`rerun4.log`).
- F8 (low): accepted, fixed. A ledger correction row states that Q3 and Q4 wait for the user decision.

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Saya menyetujui kedua perubahan `ui.md` untuk F1 pada code head `b59182a6`. BB39 masih belum membuktikan urutan commit yang diklaim, dan BB46 melewatkan satu dari 11 rute papan. Ledger `final gate` mencatat ketiga hasil secara transparan dan cukup untuk mendokumentasikan satu run API penuh yang lulus pada code head, dengan 3.341 tes lulus dan penyebab kegagalan run 2 belum diketahui.

Findings:

- id: F2
  severity: low
  rule: AC12
  path: docs/qa/2026-12-25-ticket-kanban.md:41
  evidence: BB12 menyatakan delapan operasi dilakukan pada setiap status. Log mendukung delapan penolakan, snapshot sebelum dan sesudah yang sama, serta tampilan hanya baca untuk `rejected` dan `closed`. Bukti `resolved` mencatat dua perubahan papan.
  fix: Pisahkan langkah untuk `resolved` dari langkah untuk `rejected` dan `closed`. Cantumkan operasi dan pemeriksaan keadaan yang benar-benar dilakukan untuk setiap status.

- id: F3
  severity: medium
  rule: AC39
  path: docs/qa/2026-12-25-ticket-kanban.md:68
  evidence: `rerun3.mjs:34–45` menghitung semua sesi yang menunggu lock di database. Hitungan 1 lalu 2 dapat mencakup transaksi lain. Log menunjukkan dua respons 200 dan judul akhir Sari, tetapi tidak mengaitkan kedua penunggu dengan PATCH Budi dan Sari pada papan tiket 72.
  fix: Identifikasi pemegang lock dan kedua transaksi PATCH dalam bukti. Catat bahwa Budi menunggu lock papan sebelum Sari mengantre, lalu verifikasi dua respons 200 dan judul akhir Sari.

- id: F4
  severity: low
  rule: AC6, AC33
  path: docs/qa/2026-12-25-ticket-kanban.md:35
  evidence: `rerun2.mjs:164–168` mencari teks pada empat respons BB6 tanpa memeriksa status HTTP. Pemeriksaan notifikasi dan Dasbor IT untuk BB33 di baris 127–132 juga hanya mencari teks. Respons gagal tanpa teks yang dicari dapat memenuhi kedua pemeriksaan.
  fix: Rekam status sukses dan periksa bentuk respons sebelum menyimpulkan bahwa field, judul, hitungan, atau penanda tidak muncul.

- id: F5
  severity: low
  rule: docs/qa/README.md §Black box testing
  path: docs/qa/2026-12-25-ticket-kanban.md:75
  evidence: BB46 menyebut 10 pasangan metode dan path sebagai semua rute. `board.route.ts:66` juga mendaftarkan `POST /:number/board/columns/:column_id/done`. `rerun2.log` yang dirujuk tidak memuat baris 401. Log API aplikasi mencatat 401 untuk 10 pasangan pada tiket 62 di `api.log:1363–1426`.
  fix: Lengkapi bukti 401 untuk rute `done`. Rujuk log yang mencatat semua 11 pasangan dan sesuaikan baris `qa-fix` di ledger.

- id: F8
  severity: low
  rule: docs/qa/README.md §Findings and result
  path: docs/plans/2026-12-25-ticket-kanban.md:250
  evidence: Laporan QA sudah berstatus `DRAFT` dan kotak sign-off masih terbuka. Q3 dan Q4 menunggu keputusan pengguna, sedangkan ledger `white box` masih mencatat `2 low accepted`.
  fix: Tambahkan baris koreksi ledger yang menyatakan Q3 dan Q4 masih menunggu keputusan pengguna.

Coverage: Saya memeriksa `r2.diff`, `r2-ui.diff`, disposisi F1–F8, laporan QA, ledger, kedua log rerun, kedua skrip, dan catatan 401 pada log API. Untuk F1, saya mencocokkan `ui.md:208` dan `:210` dengan alur refetch, kontrol edit, dan penutupan dialog kartu di `board.queries.ts`, `use.board.ts`, `board-tab.tsx`, dan `card-dialog.tsx`. Untuk F4, bukti mendukung tanggal dan penanda BB32, penanda dalam kartu BB33, progres 2 dari 5 di BB34, serta perbandingan keadaan BB44. F6 dan F7 selesai. Referensi WB3, WB4, WB16, dan WB21 mengarah ke implementasi serta tes yang disebut, dan ledger ARC mencantumkan `063b1b84`. Kedua catatan keamanan berstatus PASS.

### Coverage (owasp.md)

- Idempotency: n/a — delta tidak menambah operasi mutasi atau mengubah perilaku pengulangan.
- Race conditions: found — bukti BB39 belum mengikat kedua penunggu lock ke permintaan yang diuji. Lihat F3.
- N+1: n/a — delta tidak mengubah jalur pembacaan data aplikasi.
- A01 Access control / API1 / API5 / API7: not found — pemeriksaan dokumenter BB6 dan BB44 mencakup respons 403 dan 404. Keterbatasan bukti BB6 tercatat di F4. API7 n/a karena delta tidak menambah panggilan keluar. Isolasi tenant n/a sesuai S09.
- A02 Misconfiguration / API8: n/a — delta tidak mengubah konfigurasi aplikasi atau middleware.
- A03 Supply chain: n/a — delta tidak mengubah dependensi.
- A04 Cryptography: n/a — delta tidak mengubah token, kunci, atau konfigurasi TLS.
- A05 Injection: n/a — delta tidak mengubah SQL aplikasi, pemrosesan input, atau render HTML.
- A06 Insecure design / API6: n/a — delta tidak mengubah alur bisnis atau batas penggunaannya.
- A07 Authentication / API2: found — cakupan bukti BB46 melewatkan satu rute. Lihat F5.
- A08 Data integrity: not found — snapshot BB12 mendukung bahwa operasi yang dicoba pada `rejected` dan `closed` tidak mengubah papan.
- A09 Logging and alerting: not found — referensi WB21 mengarah ke pencatatan penghapusan kartu dan tes kegagalan insert log Q18. Delta tidak mengubah alerting.
- A10 Exceptional conditions: not found — kedua baris UI sesuai dengan alur refetch gagal, penolakan edit, dan respons 409 pada simpan kartu.
- API3 Object properties: n/a — delta tidak mengubah skema permintaan atau DTO respons.
- API4 Resource consumption: n/a — delta tidak mengubah batas data, waktu tunggu, atau rate limit aplikasi.
- API9 Inventory: found — hitungan BB46 tidak cocok dengan 11 pasangan metode dan path. Lihat F5.
- API10 Third-party APIs: n/a — delta tidak mengubah integrasi pihak ketiga.

Limitations: Review baca saja. Saya tidak menjalankan tes, gate, atau browser. Penilaian tiga run API penuh didasarkan pada ledger, karena keluaran mentahnya tidak tersedia dalam bukti yang diberikan. `team:whoami` tidak dapat menjangkau `origin/dev`, sehingga posisi QA mengikuti konteks penugasan.
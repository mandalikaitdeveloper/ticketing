# QA final review r3: ticket-kanban

Reviewed commit: `538c7ee4` · Delta: `d23455ce..538c7ee4` · Stage: QA final review (team mode), round 3 (the cap), 2026-12-28
Reviewer: Codex CLI 0.179.0, `gpt-6.2-sol`, effort medium, `codex exec -s read-only -c approval_policy=never`, `CODEX_HOME=/Users/mandalika/.codex`. Under the QA position (Mikael).

Verdict: APPROVED. 0 high, 0 medium, 2 low. r2 F3, F5, F8 closed.

## Dispositions

- F2 (low): accepted, fixed in the wording. BB12 (2) says that only the card count of the resolved board is checked; the full before-and-after check is on the rejected and closed boards.
- F4 (low): accepted, fixed in the wording. BB6 and BB33 say which answers are checked for their shape and that the dashboard list is not compared before and after. No new run: AC33 is also covered by the BE test `board.route.test.ts` (WB rows) and the mark check on screen.

## Reviewer reply (verbatim)

Verdict: APPROVED
Summary: [Certain] Delta `d23455ce..538c7ee4` menutup F3, F5, dan F8. F2 dan F4 masih menyisakan dua temuan rendah pada bukti QA. Ledger `final gate` mencatat ketiga run secara transparan dan cukup untuk mendokumentasikan run API penuh yang lulus dengan 3.341 tes.

Findings:

- id: F2
  severity: low
  rule: AC12
  path: docs/qa/2026-12-25-ticket-kanban.md:41
  evidence: BB12 sudah memisahkan langkah per status. Untuk `resolved`, laporan menyatakan ketiga kartu tetap sama, tetapi `e2e.mjs:425` hanya memeriksa bahwa jumlah kartu masih tiga. Bukti itu tidak membandingkan isi kartu atau nama kolom yang dicoba diubah.
  fix: Tulis bahwa jumlah kartu tetap tiga, atau lampirkan perbandingan keadaan papan sebelum dan sesudah kedua permintaan.
- id: F4
  severity: low
  rule: AC6, AC33
  path: docs/qa/2026-12-25-ticket-kanban.md:62
  evidence: `rerun4c.log` mencatat empat respons 200 dan mengonfirmasi tiket 68 pada detail dan daftar. `rerun4.mjs:29` hanya memeriksa keberadaan `data` untuk riwayat dan notifikasi. Untuk BB33, `rerun4.mjs:70–73` memeriksa status, keberadaan `data`, dan teks `Kartu C`. Bukti itu belum memeriksa bentuk daftar Dasbor IT atau memastikan hasilnya tetap sama.
  fix: Catat bentuk data riwayat, notifikasi, dan Dasbor IT. Untuk BB33, bandingkan isi daftar sebelum dan sesudah perubahan kartu.

Coverage: Saya membaca delta, disposisi r2, BB6, BB12, BB33, BB39, BB46, ledger, skrip terkait, dan log yang dirujuk. BB39 mencatat rantai PID pemegang lock → Budi → Sari, dua respons 200, dan judul akhir Sari. BB46 mencocokkan 11 pasangan metode dan path dengan 11 respons 401. Koreksi ledger menempatkan Q3 dan Q4 kembali pada keputusan pengguna. Kedua catatan keamanan mencantumkan status PASS.

- Idempotency: n/a. Delta hanya mengubah dokumentasi QA.
- Race conditions: not found. Rantai lock dan hasil akhir BB39 mendukung urutan yang dilaporkan.
- N+1: n/a. Delta tidak mengubah kueri aplikasi.
- A01 Access control / API1 / API5 / API7: n/a untuk perubahan implementasi. Lihat F4 untuk batas bukti BB6.
- A02 Misconfiguration / API8: n/a. Delta tidak mengubah konfigurasi.
- A03 Supply chain: n/a. Delta tidak mengubah dependensi.
- A04 Cryptography: n/a. Delta tidak mengubah implementasi kriptografi.
- A05 Injection: n/a. Delta tidak mengubah pemrosesan input aplikasi.
- A06 Insecure design / API6: n/a. Delta tidak mengubah alur bisnis.
- A07 Authentication / API2: n/a untuk perubahan implementasi. BB46 mencatat 401 pada seluruh 11 rute.
- A08 Data integrity: found pada bukti QA. Lihat F2 untuk batas pemeriksaan keadaan papan `resolved`.
- A09 Logging and alerting: n/a. Delta tidak mengubah pencatatan atau pemberitahuan operasional.
- A10 Exceptional conditions: n/a. Delta tidak mengubah penanganan kesalahan.
- API3 Object properties: n/a. Delta tidak mengubah skema atau DTO.
- API4 Resource consumption: n/a. Delta tidak mengubah batas pemakaian sumber daya.
- API9 Inventory: not found. Sebelas pasangan pada log BB46 cocok dengan deklarasi rute papan.
- API10 Third-party APIs: n/a. Delta tidak mengubah integrasi pihak ketiga.

Limitations: Review ini baca-saja. Saya tidak menjalankan tes atau gate. Penilaian run API penuh bersandar pada ledger karena keluaran mentah ketiga run tidak disertakan. Cakupan OWASP terbatas pada relevansi delta dokumentasi dan bukti QA.
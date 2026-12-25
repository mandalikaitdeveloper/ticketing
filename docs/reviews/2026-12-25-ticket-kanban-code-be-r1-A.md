# CODE review be r1, slice A (contract) — ticket-kanban

- Reviewed commit: `4422b2336300abadcc7c5a6c7bc188bda3eb4b05` (branch `feature/ticket-kanban-be`), slice diff `/tmp/ticket-kanban/code/slice-A.diff` (`c5e35a0d..4422b233`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Builder: Claude Code `claude-sonnet` (contract and be executors); orchestrator `claude-opus-5-5`
- Prompt: `/tmp/ticket-kanban/code/prompt-A.txt`

## Reviewer reply (verbatim)

Verdict: REVISE

Summary: **[Certain]** Pada slice A commit `4422b2336300abadcc7c5a6c7bc188bda3eb4b05`, batas panjang menolak sebagian teks yang memenuhi BR7 dan BR12. Kontrak nomor tiket juga perlu penyelarasan karena rencana menetapkan 422 untuk nomor di luar rentang PostgreSQL, sementara H03 menetapkan 404.

Findings:
- id: F1
  severity: medium
  rule: BR7, BR12
  path: packages/shared/src/ticket/board/board.schema.ts:38
  evidence: `.max()` menghitung unit UTF-16. Nama berisi 21 emoji `😀` memiliki 42 unit, sehingga ditolak meski masih dalam batas 40 karakter. Hal yang sama berlaku pada judul dan catatan di baris 45 dan 51. Pengujian batas hanya memakai ASCII.
  fix: Hitung Unicode code point setelah trim agar batas sesuai dengan `varchar` PostgreSQL. Tambahkan kasus karakter di luar BMP pada batas dan satu karakter di atasnya.
- id: F2
  severity: medium
  rule: H03, N6
  path: packages/shared/src/ticket/board/board.schema.ts:62
  evidence: Skema yang diwarisi dari `ticket.schema.ts:185` menerima `2147483648`. `assertTicketNumber` di `ticket.service.ts:211` kemudian memakai `ticketNotFound`, sesuai H03. Rencana di `docs/plans/2026-12-25-ticket-kanban.md:124` secara eksplisit menjanjikan 422 untuk kasus yang sama.
  fix: Minta ARC menyelaraskan N6 dengan H03 dan `assertTicketNumber`. Tambahkan uji rute untuk `2147483648` dengan status dan kode yang disepakati.
- id: F3
  severity: low
  rule: BR17, N3
  path: packages/shared/src/ticket/board/board.schema.ts:102
  evidence: `zCalendarDate` memanggil `Date.UTC(year, …)` di `packages/shared/src/lib/boundary.ts:24`. JavaScript menafsirkan tahun 0–99 sebagai 1900–1999. Akibatnya, `0099-12-31` ditolak pada permintaan dan jawaban, walaupun format dan tanggalnya valid.
  fix: Perbaiki pemeriksaan tahun pada helper bersama. Uji `0099-12-31`, tanggal kabisat yang valid, dan penolakan tahun `0000`.
- id: F4
  severity: low
  rule: H02
  path: packages/shared/src/ticket/board/board.schema.ts:36
  evidence: Trim berjalan sebelum pemeriksaan karakter kontrol. `"\nSiap"` lolos sebagai `"Siap"`, meski aturan input satu baris menolak LF. Uji di `board.schema.test.ts:148` hanya menempatkan LF di tengah teks. Judul memiliki urutan yang sama.
  fix: Periksa karakter kontrol pada input asli, lalu trim sebelum memeriksa panjang. Tambahkan uji LF, CR, dan tab pada kedua ujung judul dan nama.
- id: F5
  severity: low
  rule: H01
  path: packages/shared/src/ticket/board/board.schema.ts:75
  evidence: Create dan rename mengekspor dua pasangan skema dan DTO dengan bentuk `{ name }` yang identik. H01 mewajibkan pasangan dasar. EX-H01 membatasi pengecualian skema per aksi pada berkas yang sudah ada pada 18 Desember 2026.
  fix: Pakai satu pasangan skema dan DTO dasar untuk create dan rename. Pertahankan bentuk permintaan dan validasi ketat pada kedua rute.
- id: F6
  severity: low
  rule: BR18
  path: packages/shared/src/ticket/board/board.schema.test.ts:192
  evidence: Fixture jawaban menempatkan satu kartu dalam kolom selesai, tetapi mengisi `progress.done` dengan `0`. Uji kemudian menerima fixture itu sebagai contoh papan lengkap.
  fix: Set `progress.done` ke `1` pada fixture. Uji perhitungan progres di lapisan layanan sesuai T8.

Coverage: Saya membaca diff slice A, ketujuh berkas sumber dan tes, dokumen board, T4 dan T7–T11, N1–N8, aturan backend dan OWASP, kode tetangga yang relevan, ledger, serta laporan keamanan BE. Saya mencocokkan BR1–BR26, AC1–AC44, dan AB1–AB12 dengan bagian kontrak yang relevan. Ledger mencatat 224 tes migrasi lulus pada T7. Laporan BE mencatat pengujian 401 dan 403 untuk 11 rute serta pemeriksaan pencatatan aktivitas.

### Coverage (owasp.md)

- Idempotency: n/a. Keputusan S11 berlaku. PK mencegah dua papan untuk satu tiket.
- Race conditions: not found pada DDL. Dua create untuk satu tiket bertemu di PK. FK komposit mencegah kartu menggantung saat pemindahan bersaing dengan penghapusan kolom. Indeks parsial menolak kolom selesai kedua. Pada urutan kunci terdokumentasi, resolve menunggu kunci tiket dan tidak mengambil kunci papan. Bukti T07 untuk batas dan pengurutan berasal dari laporan BE.
- N+1: not found pada slice. Reset memakai operasi tetap. Untuk papan berisi 200 kartu, laporan BE mencatat tiga kueri baca dan satu pernyataan per daftar yang diurutkan ulang.
- A01 Access control / API1 / API5 / API7: not found pada scope dan FK. `read-own` memberi nol akses papan. FK menolak kolom dari tiket lain. Urutan 403–404–403 tercakup dalam laporan BE. API7 dan isolasi tenant n/a.
- A02 Misconfiguration / API8: n/a pada slice. Laporan BE mencatat batas isi permintaan 32 KiB.
- A03 Supply chain: n/a. Diff tidak mengubah dependensi.
- A04 Cryptography: n/a. Diff tidak mengubah token, kunci, atau rahasia.
- A05 Injection: found, F4 untuk celah validasi LF di tepi input. SQL migrasi statis dan SQL reset memakai tagged template.
- A06 Insecure design / API6: not found pada invariant DB yang diperiksa. Batas jumlah dan kewajiban satu kolom selesai mengikuti pengecualian D13. API6 n/a pada slice.
- A07 Authentication / API2: n/a. Diff tidak mengubah autentikasi. Bukti 401 berasal dari laporan BE.
- A08 Data integrity: not found pada PK, FK `RESTRICT`, indeks unik, CHECK, dan reset. Pencatatan aktivitas mengikuti Q18 menurut laporan BE.
- A09 Logging and alerting: n/a pada sumber slice. Laporan BE mencatat sanitasi judul pada log penghapusan sesuai Q17.
- A10 Exceptional conditions: found, F2 dan F3. Pemeriksaan NUL menolak input sebelum penulisan.
- API3 Object properties: not found. Body ketat menolak field server. Skema jawaban tidak membawa kredensial.
- API4 Resource consumption: found, F1 pada penghitungan panjang. Rentang posisi sesuai dengan CHECK. Bukti batas jumlah berasal dari laporan BE.
- API9 Inventory: n/a pada slice. Dokumen API mencantumkan 11 rute. Sinkronisasi Postman dijadwalkan pada T19.
- API10 Third-party APIs: n/a. Slice tidak menambah panggilan pihak ketiga.

Limitations: Review ini hanya baca. Saya tidak menjalankan Git, tes, atau gate. Implementasi rute, re-export backend, layanan board, dan tes integrasi berada di luar slice A. Kesimpulan tentang urutan otorisasi, pencatatan aktivitas, dan konkurensi layanan mengacu pada dokumen serta bukti pekerja.

## Dispositions (orchestrator)

- F1 medium — accepted. ARC fix dispatch: count length in Unicode code points (`[...value].length`) for name, title, notes, to match `varchar(n)`; tests with non-BMP characters at the limit and one above.
- F2 medium — accepted (docs). Plan N6 now says a too-large `:number` answers 404 `TICKET_NOT_FOUND` (H03, `assertTicketNumber`), and a non-positive or non-integer one 422.
- F3 low — accepted risk. The shared `zCalendarDate` helper is used by the holiday module too; years 0–99 have no business use here. Not changed in this feature.
- F4 low — accepted risk. Same order as `ticket.schema.ts:29-33` (trim, then checks); a leading or trailing LF is trimmed and never stored.
- F5 low — accepted. ARC fix: one base column-name request schema and DTO for create and rename.
- F6 low — accepted. ARC fix: the fixture sets `progress.done` to 1.

# CODE review be r1, slice B (backend source) — ticket-kanban

- Reviewed commit: `4422b2336300abadcc7c5a6c7bc188bda3eb4b05` (branch `feature/ticket-kanban-be`), slice diff `/tmp/ticket-kanban/code/slice-B.diff` (`c5e35a0d..4422b233`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Builder: Claude Code `claude-sonnet` (contract and be executors); orchestrator `claude-opus-5-5`
- Prompt: `/tmp/ticket-kanban/code/prompt-B.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Pemindahan kartu dan kolom dapat membuat `updated_at` mundur saat transaksi menunggu lock. [Likely] Pemeriksaan nama kolom juga dapat menolak nama Unicode yang dianggap berbeda oleh indeks PostgreSQL.

Findings:
- id: F1
  severity: medium
  rule: BR21, D14
  path: apps/api/src/modules/application/ticket/board/board.service.ts:243
  evidence: `NOW()` memakai waktu mulai transaksi. Jika A memegang lock papan, B mulai dan menunggu, lalu A mengedit kartu dan commit, pemindahan oleh B menyimpan waktu sebelum edit A. `updated_by_id` menunjuk B, tetapi `updated_at` mundur. Pemindahan kolom memakai ekspresi yang sama pada baris 214.
  fix: Gunakan `statement_timestamp()` pada kedua `UPDATE` agar waktu diambil setelah lock diperoleh. Tambahkan uji konkurensi yang menahan lock dan memeriksa metadata hasil pemindahan.

- id: F2
  severity: medium
  rule: BR7, E03
  path: apps/api/src/modules/application/ticket/board/board.service.ts:183
  evidence: Tambah dan rename memakai `toLowerCase()` pada baris 287 dan 313. Indeks unik memakai PostgreSQL `lower(name)`. JavaScript menyamakan `ΟΣ` dengan `ος` karena aturan sigma akhir. Pada kolasi PostgreSQL yang memetakan `Σ` ke `σ` tanpa konteks, indeks membedakan keduanya, tetapi service mengembalikan `409 BOARD_COLUMN_NAME_TAKEN`.
  fix: Jadikan indeks unik sumber keputusan nama duplikat. Pertahankan pemeriksaan batas kolom sebelum insert dan pemetaan P2002 ke 409. Uji tambah dan rename dengan nama Unicode terhadap PostgreSQL.

- id: F3
  severity: low
  rule: D09, T09
  path: apps/api/src/modules/application/ticket/board/board.service.ts:54
  evidence: `flow.md:43` dan bukti keamanan baris 52 dan 78 menyatakan perakitan papan memakai tiga kueri dengan relasi orang di-join. Pemanggilan Prisma ini memuat tiga relasi melalui nested `select` tanpa menetapkan strategi join. Tinjauan statis memastikan tidak ada kueri per kartu, tetapi belum membuktikan jumlah statement SQL.
  fix: Verifikasi jumlah statement pada papan berisi kartu dengan ketiga relasi. Gunakan join yang eksplisit bila perlu untuk memenuhi `flow.md`, lalu catat hasilnya dalam bukti.

- id: F4
  severity: low
  rule: T11, L222
  path: docs/reviews/2026-12-25-ticket-kanban-be-security.md:88
  evidence: Baris 7–10 mencatat bahwa temuan sudah diperbaiki dan NUL kini menghasilkan 422. Blok OWASP pada baris 83 dan 88 masih mencatat temuan aktif, termasuk `NUL gives 500`, dan tabel abuse case baris 99–100 masih menunjuk F1 tanpa status perbaikan.
  fix: Perbarui blok OWASP dan tabel abuse case dengan hasil re-review. Pertahankan riwayat temuan awal di bagian Findings.

Coverage: Saya membaca seluruh diff slice B dan memeriksa sembilan file yang ditetapkan. Saya membandingkan implementasi dengan BR1–BR26, AC1–AC44, AB1–AB12, kontrak API, desain data, serta T4 dan T7–T11. Saya memeriksa langsung tabel uji 401/403 untuk 11 endpoint dan memakai laporan worker untuk hasil uji lain.

- Idempotency: n/a. Keputusan S11 berlaku untuk penulisan papan.
- Race conditions: found (F1). Pada 199 kartu, lock papan membuat penambahan kedua membaca jumlah setelah commit pertama. Pada delete versus move, operasi kedua melihat kolom hilang atau sudah berisi kartu. Resolve dan perubahan helper mengambil lock tiket eksklusif. Penulisan papan memakai urutan tiket lalu papan, sedangkan jalur resolve yang diperiksa tidak meminta lock papan.
- N+1: not found. Pembacaan kartu dan relasi dibatasi per papan. Pengurutan ulang memakai satu `UPDATE` per daftar. Jumlah statement masih perlu bukti (F3).
- A01 Access control / API1 / API5 / API7: not found. Semua endpoint punya guard eksplisit. Service memeriksa scope baca sebelum scope edit. Lookup kartu dan kolom memakai ID dan nomor tiket. API7 dan isolasi tenant n/a.
- A02 Misconfiguration / API8: not found. Semua mutasi memasang batas body 32 KiB. Diff tidak mengubah CORS, header keamanan, atau rute debug.
- A03 Supply chain: n/a. Slice tidak mengubah dependensi.
- A04 Cryptography: n/a. Slice tidak mengubah kunci, rahasia, atau token.
- A05 Injection: not found. SQL memakai tagged template dan parameter terikat. Teks log dibersihkan dari karakter kontrol. Bukti worker mencatat perbaikan validasi teks.
- A06 Insecure design / API6: found (F2). Pemeriksaan duplikat memakai dua aturan pelipatan huruf. Batas kolom dan kartu diperiksa di bawah lock. API6 n/a untuk kategori alur sensitif pada checklist.
- A07 Authentication / API2: not found. Rute dipasang pada kelompok tiket dan tabel pengujian mencakup 401 tanpa token serta 403 dengan `is_system: false`.
- A08 Data integrity: found (F1). Semua perubahan papan memanggil activity log setelah commit sesuai Q18. Penulisan papan tidak memperbarui tiket atau riwayatnya.
- A09 Logging and alerting: not found. Judul yang disetujui dalam Q17 masuk ke log penghapusan setelah karakter kontrol dibuang. Alerting berada di luar perubahan.
- A10 Exceptional conditions: not found pada jalur yang diperiksa. Service memakai `AppError` untuk kegagalan bisnis. Laporan worker mencatat hasil 422 setelah perbaikan NUL. Bukti tertulis masih perlu diselaraskan (F4).
- API3 Object properties: not found. Route memakai validator dari skema shared, respons memetakan properti orang yang diperlukan, dan identitas editor berasal dari sesi.
- API4 Resource consumption: not found. Body dibatasi 32 KiB dan papan dibatasi 10 kolom serta 200 kartu.
- API9 Inventory: not found. Sebelas registrasi cocok dengan dokumentasi API dan tabel route-key. Postman dijadwalkan pada T19.
- API10 Third-party APIs: n/a. Slice tidak menambah panggilan pihak ketiga.

Limitations: Saya tidak menjalankan Git, tes, atau gate sesuai instruksi. Skema shared, migrasi, pengujian board di luar slice, dan perilaku frontend dinilai dari dokumen serta bukti worker. Kolasi runtime dan jumlah statement SQL belum diverifikasi.

## Dispositions (orchestrator)

- F1 medium — accepted. BE fix: `statement_timestamp()` in the move statements; a held-lock test checks the moved card's `updated_at` is not before the earlier commit.
- F2 medium — accepted. BE fix: the duplicate-name pre-check compares with PostgreSQL `lower(name)` in SQL (same as the index); P2002 on `ticket_board_columns_name_ci` stays mapped to 409; a Unicode test (`ΟΣ` / `ος`).
- F3 low — accepted risk. No statement-count helper exists (T09 gap, recorded in the security file); the read uses bulk queries per board.
- F4 low — accepted. BE fix: the OWASP block and the abuse-case table of the security file show the re-review state.

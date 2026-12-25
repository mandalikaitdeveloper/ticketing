# DESIGN review r1 — ticket-kanban

- Reviewed commit: `ddfa646b184e4682c5ad084eb7db49f16de780fc`
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only (`codex exec -s read-only -c approval_policy=never`, `CODEX_HOME=/Users/mandalika/.codex`)
- Author: Claude Code (`claude-opus-5-5`), orchestrator
- Prompt: `/tmp/ticket-kanban/design-r1.txt`; raw output `/tmp/ticket-kanban/design-r1.out`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Desain masih dapat mengungkap isi papan melalui respons mutasi dan Log Aktivitas. Urutan penguncian sesuai dengan penulis tiket yang diperiksa, tetapi pembacaan papan, jaminan audit, dan beberapa kriteria penerimaan perlu diperjelas sebelum kontrak dikunci.

Findings:
- id: F1
  severity: high
  rule: BR3, BR4, BR5, S05
  path: docs/modules/ticket/board/flow.md:68
  evidence: Akun dengan `read-own` dan `assign` dapat mengubah papan. `GET /board` mengembalikan 403, tetapi mutasi mengembalikan seluruh papan menurut `api.md:45`. PIC dengan `work` saja juga lolos langkah 5, meski BR5 menetapkan 404 bagi pemegang `work` yang tidak dapat membaca tiket.
  fix: Pisahkan izin mutasi dari izin menerima data papan. Tegakkan 404 untuk kasus `work` di BR5. Pertahankan hak edit `assign` sesuai Q12 dan batasi respons mutasi bagi editor tanpa cakupan baca papan. Dokumentasikan urutan 403 dan 404 untuk kombinasi kunci tersebut.

- id: F2
  severity: high
  rule: BR4, BR21, S05
  path: docs/modules/ticket/board/api.md:99
  evidence: Deskripsi audit memuat nomor tiket dan judul kartu. `activity-log.route.ts:18–22` hanya memeriksa `activityLogRead`. `activity-log.service.ts:54–100` mengembalikan deskripsi tanpa cakupan tiket. Pemohon dengan `read-own` dan `activity-log:read` dapat menerima judul kartu dari tiketnya.
  fix: Tetapkan cara menandai entri audit papan dan terapkan cakupan BR3 pada entri tersebut sebelum pencarian, penghitungan, dan paginasi. Pertahankan judul kartu pada audit penghapusan sesuai BR21.

- id: F3
  severity: medium
  rule: BR3, BR9, BR16, BR18, BR26, D14
  path: docs/modules/ticket/board/flow.md:40
  evidence: GET memeriksa cakupan lalu mengambil papan, kolom, dan kartu melalui pembacaan terpisah tanpa snapshot bersama. Pemindahan kartu dan penghapusan kolom sumber dapat menghasilkan progres dari dua keadaan berbeda. Helper yang lolos pemeriksaan awal juga dapat menerima isi papan yang baru ditulis setelah aksesnya dicabut.
  fix: Ambil cakupan, status, keanggotaan, kolom, dan kartu dari satu snapshot yang konsisten. Dokumentasikan titik efektif pencabutan akses untuk GET yang sedang berjalan.

- id: F4
  severity: medium
  rule: BR3, BR19
  path: docs/modules/ticket/board/ui.md:143
  evidence: `work.service.ts:139–145` mengizinkan resolve bagi PIC dengan `ticket:work`. PIC yang membuka tiket lewat `read-own` tetap dapat resolve. Tanpa kunci baca IT, GET papan mengembalikan 403 dan dialog menyembunyikan peringatan meski kartu masih terbuka.
  fix: Nyatakan bahwa peringatan hanya dapat muncul dalam cakupan baca BR3 dan selaraskan matriks izin dengan batas itu. Jika BR19 dimaksudkan berlaku untuk PIC tanpa cakupan tersebut, minta keputusan eksplisit sebelum mengunci kontrak.

- id: F5
  severity: medium
  rule: BR3, S05
  path: docs/modules/ticket/board/ui.md:46
  evidence: Visibilitas pemicu tab dijelaskan berdasarkan kunci saja, sementara matriks di `ui.md:152` menolak staf di luar tim. Pemilik tiket dengan `read-own` dan `read-assigned` dapat membuka detail melalui `read-own`, melihat tab, lalu menerima 404.
  fix: Terapkan predikat BR3 yang lengkap pada pemicu tab, akses langsung melalui `?tab=papan`, dan pemuatan data. Gunakan identitas PIC dan helper dari detail tiket.

- id: F6
  severity: medium
  rule: BR21, R002, S02
  path: docs/modules/ticket/board/flow.md:78
  evidence: Audit dijalankan setelah commit. `activity-logger.ts:30–59` menelan kegagalan penyimpanan. Penghapusan kartu dapat sukses tanpa entri audit. Selain itu, AC38 mengharapkan nama Budi, sementara `LoggingActivity` menyimpan email dan API log mengembalikan email.
  fix: Tetapkan pencatatan yang tahan kegagalan untuk setiap perubahan, termasuk penghapusan. Selaraskan identitas yang harus dapat diverifikasi oleh AC38 dengan data audit yang disimpan.

- id: F7
  severity: medium
  rule: BR8, BR9, BR13, D13
  path: docs/modules/ticket/board/data.md:75
  evidence: Posisi boleh berulang. CHECK rentang posisi menerima sebelas kolom pada posisi `0` dan 201 kartu pada posisi `0`. Indeks parsial juga menerima papan tanpa kolom selesai. Lock menjaga penulis yang mengikuti alur layanan, sedangkan katalog D13 mewajibkan constraint database.
  fix: Tambahkan penegakan database yang sesuai, atau catat pengecualian D13 melalui keputusan yang berwenang. Jelaskan bahwa CHECK posisi hanya membatasi nilai posisi. Pertahankan `lower(name)` dan FK komposit sebagai constraint yang terpisah.

- id: F8
  severity: medium
  rule: D13, L014
  path: docs/modules/ticket/board/data.md:55
  evidence: Dokumen menyatakan Prisma tidak bisa mendeklarasikan indeks unik parsial. `schema.prisma:4` mengaktifkan `partialIndexes`, dan `schema.prisma:450` sudah menggunakan `@@unique(..., where: raw(...))`. `data.md:95` juga menyatakan tidak ada indeks parsial meski tabel model menetapkannya.
  fix: Deklarasikan indeks unik kolom selesai di `schema.prisma`. Pertahankan SQL manual untuk indeks ekspresi `lower(name)` dan CHECK. Koreksi keterangan strategi hapus agar menyebut bahwa hanya indeks untuk soft delete yang tidak diperlukan.

- id: F9
  severity: medium
  rule: BR14, BR21, D09
  path: docs/modules/ticket/board/flow.md:114
  evidence: Pindah kartu dalam kolom yang sama diperlakukan sebagai renumber sumber lalu renumber tujuan, tanpa menetapkan bahwa keduanya memakai daftar setelah kartu dikeluarkan. SQL mentah di baris 119 juga tidak menerapkan `@updatedAt` Prisma pada kartu yang dipindah.
  fix: Definisikan posisi sebagai indeks akhir setelah kartu dikeluarkan. Untuk pindah dalam satu kolom, susun dan tulis satu daftar akhir. Tetapkan timestamp dan aktor secara eksplisit untuk kartu yang dipindah dan jelaskan perlakuan metadata kartu tetangga.

- id: F10
  severity: medium
  rule: BR17, H06
  path: docs/modules/ticket/board/api.md:13
  evidence: Kontrak menjanjikan `YYYY-MM-DD` dan merujuk bentuk date-only dari `zDate`. `packages/shared/src/lib/boundary.ts:32–52` juga menerima timestamp dan mengubah input menjadi `Date`. Input `2026-12-25T00:30:00+07:00` dapat diterima dan berubah menjadi tanggal UTC sebelumnya.
  fix: Tetapkan skema wire khusus tanggal kalender. Tolak timestamp dan dokumentasikan konversi ke serta dari `@db.Date` tanpa pergeseran tanggal wire.

- id: F11
  severity: medium
  rule: AC23, AC24, AC41
  path: docs/modules/ticket/board/api.md:65
  evidence: POST hanya menerima `column_id` dan `title`. AC23 menyebut pembuatan dengan `notes`, AC24 menguji catatan 2001 karakter lewat penambahan kartu, dan AC41 menambah kartu dengan pelaksana. Dengan kontrak ketat ini, AC24 dapat lulus karena field asing, tanpa pernah menguji batas catatan.
  fix: Dokumentasikan langkah uji yang sesuai dengan D2. Buat kartu dari judul, verifikasi nilai awal, lalu uji batas catatan dan penetapan pelaksana melalui PATCH. Pertahankan hasil bisnis setiap AC.

- id: F12
  severity: medium
  rule: AC12, BR6
  path: docs/modules/ticket/board/README.md:219
  evidence: AC12 mengharapkan papan tampil hanya-baca juga untuk `cancelled`. `ticket.utils.ts:61` hanya mengizinkan cancel saat tiket belum punya PIC, sedangkan BR6 mensyaratkan PIC untuk membuat papan. Alur produk tidak menghasilkan tiket `cancelled` yang memiliki papan.
  fix: Uji 409 dan keadaan tanpa papan untuk tiket `cancelled` yang dicapai lewat alur normal. Gunakan status yang dapat memiliki papan untuk skenario QA tampilan papan hanya-baca.

- id: F13
  severity: medium
  rule: AC27, AC39, BR22
  path: docs/modules/ticket/board/README.md:234
  evidence: AC27 menyebut posisi 1 harus menjadi posisi pertama. API memakai indeks nol, dan fixture tidak menyebut isi kolom tujuan. AC39 hanya memeriksa bahwa salah satu judul tersimpan, sehingga perilaku *first-write-wins* juga lulus.
  fix: Tambahkan fixture kolom tujuan yang berisi kartu dan petakan posisi pertama ke indeks `0`. Kendalikan urutan commit pada uji AC39 lalu periksa bahwa judul dari commit terakhir tersimpan.

- id: F14
  severity: medium
  rule: FD05, BR22
  path: docs/modules/ticket/board/ui.md:84
  evidence: Setiap respons mutasi mengganti seluruh cache. Dua respons dapat tiba terbalik, sehingga snapshot lama menimpa hasil commit terbaru. `staleTime` dan refetch saat fokus di `ui.md:161` tidak langsung memulihkan tampilan.
  fix: Tetapkan rekonsiliasi mutasi dan refetch melalui TanStack Query. Pastikan respons dari mutasi yang bertumpang tindih atau GET lama tidak menjadi keadaan akhir cache. Pertahankan *last-write-wins* tanpa menambah version check pada API.

- id: F15
  severity: low
  rule: DS-O02, DS-B01
  path: docs/modules/ticket/board/ui.md:78
  evidence: Pernyataan bahwa semua aksi papan memakai `outline` atau `ghost` bertentangan dengan tombol dialog `Simpan` berjenis `success`. Pemilih pelaksana ditetapkan sebagai `Select`, sementara `ticket.schema.ts:76–80` mengizinkan 100 helper dan DS-O02 menetapkan combobox untuk 13 hingga sekitar 200 opsi.
  fix: Batasi aturan aksi sekunder pada aksi di halaman papan. Serahkan detail aksi primer dialog dan pemilihan kontrol berdasarkan jumlah pelaksana kepada FE sesuai DESIGN.

- id: F16
  severity: low
  rule: D02, D05, D09, R011
  path: docs/modules/ticket/board/README.md:282
  evidence: Batching dan larangan query di dalam loop adalah D09. D05 mengatur whitelist pengurutan dinamis. `api.md:99` mengutip R011 untuk audit pascacommit, sedangkan R011 mengatur penggunaan client transaksi. `data.md:51–53` juga belum mencantumkan indeks FK aktor `created_by_id` dan `updated_by_id`.
  fix: Koreksi referensi aturan dan lengkapi indeks FK aktor sesuai D02.

- id: F17
  severity: low
  rule: BR2, BR6, BR9, BR10
  path: docs/modules/ticket/board/api.md:81
  evidence: Tabel error menyatakan mutasi selain create tanpa papan menghasilkan `BOARD_NOT_FOUND`, tetapi alur memeriksa `BOARD_READ_ONLY` terlebih dahulu. Kolom selesai yang berisi kartu juga memenuhi dua kondisi 409 tanpa urutan yang ditentukan. Untuk create ulang pada tiket nonaktif, `BOARD_EXISTS` dan `BOARD_READ_ONLY` sama-sama tercantum sebagai kondisi yang berlaku.
  fix: Nyatakan prioritas kode untuk kondisi yang bertumpang tindih dan selaraskan tabel dengan urutan di `flow.md`.

- id: F18
  severity: low
  rule: BR3, BR4
  path: docs/product-context.md:76
  evidence: Definisi Board menyatakan Pemohon tidak pernah melihat papan, sedangkan `product-context.md:110–115` memberi gabungan hak dari beberapa preset dan BR4 membatasi larangan pada pembaca yang hanya memakai `read-own`. `board/README.md:154` juga menyatakan `is_system` lolos semua pemeriksaan, padahal `scope.ts:5–8` mengecualikan kunci aktor dari bypass.
  fix: Gunakan cakupan BR3 dan BR4 dalam kosakata produk. Nyatakan bahwa bypass `is_system` mencakup kunci nonaktor.

Coverage: DESIGN ronde 1 untuk `ddfa646b184e4682c5ad084eb7db49f16de780fc`. Saya memeriksa kelima dokumen papan, perubahan kosakata dan cakupan produk, BR1–BR26, AC1–AC43, AB1–AB12, klarifikasi, matriks izin, serta pemetaan layar dan endpoint. Saya mencocokkan klaim dengan skema Prisma, RBAC, route dan service tiket, aturan assignment dan work, katalog backend dan frontend, serta Screen Patterns. Seluruh endpoint punya konsumen layar dan seluruh sel matriks yang tercantum terisi. `status`, `assignee`, dan `helpers` berasal dari detail tiket yang sudah ada. FK komposit layak dan sudah memiliki preseden di skema. Tidak terlihat siklus lock pada penulis tiket yang diperiksa.

Limitations: SHA dan klaim terhadap `origin/dev` tidak diverifikasi secara independen karena Git dilarang. Pemeriksaan kelayakan migrasi dan konkurensi bersifat statis. Tidak ada file yang diubah, dan tidak ada tes atau gate yang dijalankan.

## Dispositions (author)

- F1 high — accepted. A write now checks the `board` read family first (404), then `boardEdit` (403). BR5 states that an editor reads the board; AC44 added. Files: README BR5, AC7, AC44; api.md Gate; flow.md step 5.
- F2 high — accepted; business choice asked. User Q17 (2026-12-25): keep the ticket number and the card title in the delete log; BR4 names the activity log as an admin audit exception. Files: README BR4, Q17; api.md Activity log.
- F3 medium — accepted. `GET /board` runs in one `RepeatableRead` read-only transaction; the revocation point is documented. File: flow.md → Read sequence.
- F4 medium — accepted. BR19 and the resolve dialog row: the warning shows when the PIC meets BR3. Files: README BR19, ui.md Resolve dialog.
- F5 medium — accepted with a changed fix. `/me` has no person id (`packages/shared/src/me/me.schema.ts:4-15`), so the board answer (403 or 404 hides the tab) decides the tab and `?tab=papan`. File: ui.md → Tab "Papan".
- F6 medium — partly accepted. AC38 now checks the actor email that `LoggingActivity` stores. The fail-safe logger is rejected as a board issue: R002/S02 require `logActivity` after the service succeeds, and every ticket handler uses the same fail-safe path (`apps/api/src/lib/activity-logger.ts:25-59`, `ticket.controller.ts:60-135`). A durable audit for one module would diverge from the repo pattern; the user chose the activity log as the board audit (Q11).
- F7 medium — accepted. SOP decisions record the D13 exception (caps and "at least one done" in the service under the board lock; no trigger). data.md says the position CHECKs bound values only.
- F8 medium — accepted. The partial unique moves into `schema.prisma` (`partialIndexes` preview, precedent `schema.prisma:450`); the D11 line is corrected.
- F9 medium — accepted. flow.md → Order defines the final list after removal, one list for a same-column move, and explicit `updated_at` / `updated_by_id` for the moved item only.
- F10 medium — accepted. `target_date` uses `zCalendarDate` (`packages/shared/src/lib/boundary.ts:73`) and the answer writes `YYYY-MM-DD`. Files: api.md, data.md.
- F11 medium — accepted. AC23, AC24, AC41 follow design D2 (create by title, then PATCH).
- F12 medium — accepted. AC12 uses `resolved`, `closed`, `rejected` for the read-only view (reject runs from `new` with any assignment, `ticket.utils.ts:70`); `cancelled` gets the 409 create case.
- F13 medium — accepted. AC27 has a target fixture and `position` 0; AC39 controls the commit order and expects the later title.
- F14 medium — accepted. ui.md: one TanStack mutation `scope` per board and `cancelQueries` in `onMutate`.
- F15 low — accepted. Secondary-action wording limited to the board area; "Pelaksana" follows DS-O02.
- F16 low — accepted. D09 replaces D05; R011 replaced by S02; actor FK indexes added (D02).
- F17 low — accepted. api.md → Error codes states the precedence.
- F18 low — accepted. product-context Board row uses the BR3/BR4 scope; README `is_system` line names non-actor keys.

Open high or medium after r1: none (all fixed in the r2 commit).
Candidate lessons: L245 candidate — "Before a design shows a field gate in the web app, check that `/me` carries the identity it compares" (F5). Written with the fix commit if confirmed.

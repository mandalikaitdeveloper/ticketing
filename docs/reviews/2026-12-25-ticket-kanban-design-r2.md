# DESIGN review r2 — ticket-kanban

- Reviewed commit: `bfdc6269cfb19e9edfb32f9938e727585518c8d7` (delta `ddfa646b..bfdc6269 -- docs/modules docs/product-context.md`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Author: Claude Code (`claude-opus-5-5`)
- Prompt: `/tmp/ticket-kanban/design-r2.txt`; raw output `/tmp/ticket-kanban/design-r2.out`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Pembatasan cakupan mutasi dan pengecualian audit Q17 sudah tercermin dalam desain. Audit masih bisa hilang setelah kartu dihapus, dan perbaikan UI masih menyisakan celah pada visibilitas tab dan rekonsiliasi cache.

Findings:
- id: F5
  severity: medium
  rule: BR3, S05
  path: docs/modules/ticket/board/ui.md:48
  evidence: Tab ditampilkan jika GET tidak menghasilkan 403 atau 404. Staf di luar tim yang membuka detail lewat `read-own` dapat melihat tab jika GET gagal dengan 500. Baris 65 juga menyebut pembukaan tab sebagai pemicu GET, padahal hasil GET diperlukan sebelum tab muncul.
  fix: Jalankan pemeriksaan saat detail tiket dibuka. Tampilkan tab dan aktifkan `?tab=papan` setelah GET berhasil, termasuk saat responsnya `board: null`. Sediakan aksi coba lagi dari detail jika pemeriksaan gagal.
- id: F6
  severity: medium
  rule: BR21, R002, S02
  path: docs/modules/ticket/board/api.md:106
  evidence: AC38 sudah memeriksa email. Penolakan bagian audit mengacu pada pola pascacommit, tetapi `activity-logger.ts:43` menelan kegagalan penyimpanan. Jika penghapusan kartu sudah commit dan penyimpanan log gagal, kartu hilang dan baris audit yang diwajibkan BR21 tidak ada. `activity-logger.ts:11` sudah menyediakan helper untuk menulis log dalam transaksi.
  fix: Catat audit dalam transaksi yang sama dengan perubahan papan melalui helper yang tersedia. Dokumentasikan keputusan ARC untuk penggunaan helper transaksional jika pola pascacommit R002/S02 memerlukan pengecualian.
- id: F14
  severity: medium
  rule: FD05, BR22
  path: docs/modules/ticket/board/ui.md:91
  evidence: `onMutate` hanya membatalkan GET yang sudah berjalan. GET yang mulai setelah `onMutate` dapat mengambil snapshot sebelum mutasi commit. Jika GET itu selesai setelah respons mutasi mengisi cache, snapshot lama menimpa hasil terbaru.
  fix: Pertahankan serialisasi mutasi. Batalkan GET yang masih berjalan sebelum menulis respons mutasi ke cache. Setelah antrean mutasi selesai, muat ulang papan untuk menyelaraskan cache dengan server.
- id: F19
  severity: low
  rule: D14
  path: docs/modules/ticket/board/flow.md:48
  evidence: Dokumen menyebut `isolation` sebagai opsi Prisma `$transaction`. Nama opsinya adalah `isolationLevel`.
  fix: Tulis `isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead` pada spesifikasi transaksi baca.
- id: F20
  severity: low
  rule: BR7, BR8
  path: docs/modules/ticket/board/api.md:96
  evidence: Urutan baru mengelompokkan kode 409 yang tersisa. Pada papan dengan 10 kolom, penambahan nama yang sudah dipakai memenuhi kondisi `BOARD_COLUMN_LIMIT` dan `BOARD_COLUMN_NAME_TAKEN`. Desain belum menentukan kode yang menang.
  fix: Tetapkan prioritas kedua kode untuk penambahan kolom agar layanan dan pengujian memakai hasil yang sama.

Coverage: Delta DESIGN ronde 2 pada lima dokumen papan dan `docs/product-context.md`. Saya mencocokkan disposisi F1–F18 dengan delta dan rentang dokumen terkait. Saya memeriksa penolakan F6 pada logger serta memverifikasi skema `/me`, validator tanggal kalender, dan preseden indeks parsial Prisma.

Limitations: SHA dan asal delta mengikuti informasi yang diberikan karena Git dilarang. Pemeriksaan bersifat statis. Plan di luar cakupan. Tidak ada file yang diubah serta tidak ada tes atau gate yang dijalankan.

## Dispositions (author)

- F5 medium — accepted. The board query runs when the detail opens; the tab shows only after a 200 (also `board: null`); any other answer keeps it hidden and the query retries on focus or reload. File: ui.md → Tab "Papan" and its Elements row.
- F6 medium — rejected with evidence. The R002 convention gate requires `logActivity` or `logActivityFor` inside the mutating handler (`apps/api/scripts/conventions/r002-log-activity.ts:58-81`). A second write through `logActivityForTransaction` in the service would store each board change twice, and moving the only write into the service fails the gate. Changing the gate is a cross-module tooling change outside this feature. The failure path keeps the trail: `logActivityFor` writes the actor email, the activity, and the full description, which holds the ticket number and the card title, to the winston log on a failed insert (`apps/api/src/lib/activity-logger.ts:42-45`). Every ticket handler uses the same path (`ticket.controller.ts:60-135`).
- F14 medium — accepted. `cancelQueries` runs in `onMutate` and again in `onSuccess` before `setQueryData`; the board query is invalidated once when the last board mutation of the scope settles. File: ui.md → Layout.
- F19 low — accepted. flow.md names `isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead`.
- F20 low — accepted. api.md → Error codes: the limit codes win over `BOARD_COLUMN_NAME_TAKEN`, with an example.

Open high or medium after r2: F6 (rejected with evidence). Round 3 is the cap.

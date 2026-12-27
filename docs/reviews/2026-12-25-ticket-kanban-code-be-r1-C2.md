# CODE review be r1, slice C2 (tests part 2) — ticket-kanban

- Reviewed commit: `4422b2336300abadcc7c5a6c7bc188bda3eb4b05` (branch `feature/ticket-kanban-be`), slice diff `/tmp/ticket-kanban/code/slice-C2.diff` (`c5e35a0d..4422b233`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Builder: Claude Code `claude-sonnet` (contract and be executors); orchestrator `claude-opus-5-5`
- Prompt: `/tmp/ticket-kanban/code/prompt-C2.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Tes C2 mencakup 401 dan 403 untuk semua endpoint serta audit untuk setiap mutasi yang mengubah papan. Matriks N6 belum lengkap, dan tes yang menyebut `FOR SHARE` tidak membuktikan bahwa penulis papan menunggu perubahan status atau keanggotaan tiket.

Findings:
- id: F1
  severity: medium
  rule: T01, T02, S05, T9/T10 N6
  path: apps/api/src/test/ticket/board/board.route.test.ts:233
  evidence: N6 mewajibkan status dan kode galat per endpoint. `POST /board` belum menguji `TICKET_NOT_FOUND` atau `BOARD_EDIT_FORBIDDEN`. Kedua kasus itu hanya diuji melalui tambah kartu pada baris 138–157. `DELETE /columns/:column_id` belum menguji kolom yang tidak ditemukan pada baris 368–384. Tes `/done` pada baris 355–365 hanya memeriksa status 404. Matriks layanan pada `board-write.service.test.ts:225` juga melewatkan `renameColumn` untuk `resolved`, `closed`, dan `rejected`.
  fix: Lengkapi matriks N6 dengan kasus berbasis tabel dan payload valid. Periksa status serta kode respons. Sertakan `renameColumn` dalam matriks jendela tulis layanan.

- id: F2
  severity: medium
  rule: D12, D14, T07, BR6, BR15, BR22
  path: apps/api/src/test/ticket/board/board-write.service.test.ts:646
  evidence: Tes hanya membandingkan `xmin` sebelum dan sesudah tambah kartu. Hasilnya sama jika `FOR SHARE` dihapus atau diganti dengan lock yang lebih kuat. Tes balapan papan menguji `FOR UPDATE` pada papan, tetapi belum membuktikan skenario resolve atau penghapusan helper yang commit lebih dahulu. Tanpa `FOR SHARE`, penulis papan dapat membaca status atau keanggotaan lama lalu menerapkan perubahan setelah penulis tiket commit.
  fix: Pertahankan pemeriksaan `xmin` sebagai bukti BR20. Tambahkan balapan deterministik dengan penulis tiket yang memegang `FOR UPDATE`. Buktikan bahwa penulis papan menunggu lalu mendapat 409 setelah resolve, atau 404 setelah akses helper dicabut. Pastikan perubahan papan tidak tersimpan.

- id: F3
  severity: medium
  rule: T11, BR4, AC6, AB10
  path: apps/api/src/test/ticket/board/board.route.test.ts:758
  evidence: Tes tidak memeriksa keberhasilan PATCH yang mengisi catatan, tanggal, dan pelaksana. Pemeriksaan kebocoran memakai daftar substring yang tetap lolos jika respons memuat field seperti `board_card_count` atau `is_late`. Tes daftar juga tidak memastikan tiket fixture muncul dalam respons Rina.
  fix: Pastikan setiap mutasi fixture berhasil dan tiket muncul dalam daftar Rina. Bandingkan respons terurai sebelum dan sesudah mutasi dengan mengecualikan metadata yang berubah antarpermintaan. Periksa juga ketiadaan field papan pada respons tiket dan notifikasi.

- id: F4
  severity: medium
  rule: T10, AC33
  path: apps/api/src/test/ticket/board/board.route.test.ts:795
  evidence: Tes membandingkan teks respons Dasbor IT dan penghitung tanpa memeriksa status HTTP. Dua respons 403 atau 404 yang sama dapat memenuhi `toEqual`. Status PATCH pada baris 805 juga diabaikan, sehingga tes dapat lulus tanpa pernah menyimpan tanggal lampau atau pelaksana.
  fix: Periksa 200 untuk setiap pembacaan dan PATCH. Pastikan respons PATCH memuat tanggal dan pelaksana yang diminta. Bandingkan data Dasbor IT dan penghitung dari respons yang berhasil.

- id: F5
  severity: low
  rule: AC24
  path: apps/api/src/test/ticket/board/board.route.test.ts:411
  evidence: Untuk judul kosong dan 121 karakter, tes hanya memeriksa 422. AC24 juga mensyaratkan papan tidak berubah. Regresi yang sempat menyisipkan kartu sebelum mengembalikan 422 akan lolos dari kedua pemeriksaan itu.
  fix: Bandingkan keadaan papan setelah kedua permintaan ditolak, sebelum mengirim judul 120 karakter yang valid.

- id: F6
  severity: low
  rule: H03, T10 N6
  path: docs/plans/2026-12-25-ticket-kanban.md:122
  evidence: N6 menyebut 422 untuk nomor tiket yang terlalu besar. `board.route.test.ts:225` mengharapkan 404 `TICKET_NOT_FOUND` untuk `2147483648`, sesuai H03 dan `assertTicketNumber` di `ticket.service.ts:211`.
  fix: Selaraskan N6 dengan H03. Bedakan parameter yang gagal validasi skema dari bilangan bulat valid yang melampaui batas PostgreSQL.

Coverage: Kedua file tes C2 dibaca lengkap. Header diff mengonfirmasi keduanya adalah file baru dalam slice ini. Pemeriksaan mencakup `board.service.ts`, `board.controller.ts`, `board.route.ts`, re-export skema BE, skema shared, dokumen modul, matriks N6, serta bukti worker T7–T11. Tes memakai layanan dan database asli. Kegagalan audit disimulasikan dengan trigger database, dan spy hanya menangkap keluaran logger. Sebelas endpoint memiliki tes 401 dan 403.

Limitations: Review statis untuk commit `4422b2336300abadcc7c5a6c7bc188bda3eb4b05`. Hasil tes, gate, dan pemeriksaan migrasi berasal dari laporan worker. Tes UI untuk AC25, AC35, AC36, AC40, dan bagian tampilan AB8 berada di track FE. File tes balapan di luar C2 diperiksa melalui daftar kasus dan laporan worker.

## Dispositions (orchestrator)

- F1 medium — accepted. BE fix: table-driven N6 cases with valid payloads, status and code per endpoint; `renameColumn` in the write-window matrix.
- F2 medium — accepted. Same fix as C1 F2 (deterministic race with a ticket writer holding `FOR UPDATE`).
- F3 medium — accepted. BE fix: assert each fixture mutation succeeds and the ticket is in Rina's list; compare parsed answers before and after, minus volatile metadata; assert no board field on ticket and notification answers.
- F4 medium — accepted. BE fix: assert 200 on each read and PATCH, the PATCH answer holds the date and the assignee, then compare Dasbor IT data.
- F5 low — accepted. BE fix: compare the board after the two refused requests.
- F6 low — accepted (docs), same as A F2.

# CODE review be r2, slice T (tests) — ticket-kanban

- Reviewed commit: `1c33bcd30066a46e505c6373452d278f95329f18`, delta `4422b233..1c33bcd3` (`/tmp/ticket-kanban/code/r2-T.diff`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Prompt: `/tmp/ticket-kanban/code/prompt-r2-T.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Tes balapan belum membuktikan bahwa penulis papan menunggu lock tiket yang dimaksud. Matriks N6 dan tes kebocoran data Requester masih memiliki celah yang dapat meloloskan regresi.

Findings:
- id: F1
  severity: medium
  rule: T07, D14
  path: apps/api/src/test/ticket/board/board-race.service.test.ts:52
  evidence: C1-F2 dan C2-F2 memakai `lockWaiters()`, yang menghitung semua sesi database dengan `wait_event_type = 'Lock'`. Sesi dari tiket lain dapat memenuhi ambang sebelum `addCard` mengantre. Penghapusan helper atau resolve bisa selesai lebih dulu, lalu tes mendapat 404 atau 409 tanpa membuktikan bahwa `addCard` pernah menunggu.
  fix: Hitung sesi dalam rantai `pg_blocking_pids` milik transaksi pemegang lock tiket. Bandingkan keadaan papan lengkap sebelum dan sesudah balapan.

- id: F2
  severity: medium
  rule: T06, T07
  path: apps/api/src/test/ticket/board/board-race.service.test.ts:46
  evidence: Jika transaksi holder gagal sebelum `taken()`, `await lockTaken` tetap menunggu hingga timeout. Jika transaksi gagal setelah lock dilepas, `await holder` pada baris 58 melempar sebelum `Promise.all(calls)`. Panggilan board yang sudah dimulai dapat berlanjut saat `afterEach` membersihkan fixture.
  fix: Pantau kegagalan holder saat menunggu lock siap. Lepas lock dan tunggu holder serta semua panggilan yang sudah dimulai sebelum meneruskan error.

- id: F3
  severity: medium
  rule: T02, T10 N6
  path: apps/api/src/test/ticket/board/board.route.test.ts:731
  evidence: C2-F1 sudah menambahkan kasus layanan yang hilang dan `renameColumn`. Namun, kasus GET baru hanya memeriksa status untuk guard 403 dan parameter 422. Tes parameter non-UUID pada rute kolom dan kartu juga hanya memeriksa status, sehingga perubahan kode respons dapat lolos.
  fix: Periksa pasangan status dan kode pada setiap baris N6, termasuk `FORBIDDEN` untuk guard dan `VALIDATION_ERROR` untuk validasi.

- id: F4
  severity: medium
  rule: T11, BR4, AC6, AB10
  path: apps/api/src/test/ticket/board/board.route.test.ts:892
  evidence: C2-F3 mengambil snapshot awal setelah `openBoard()` membuat papan. Jika respons tiket membocorkan `has_board: true` atau `board_column_count: 3`, nilainya sama pada kedua snapshot. Daftar nama field pada baris 920 juga tidak mencakup kedua contoh tersebut.
  fix: Ambil snapshot saat tiket belum memiliki papan. Buat papan melalui endpoint, periksa 201, lalu bandingkan respons Requester setelah papan dibuat dan kartu diubah.

- id: F5
  severity: low
  rule: T02, T10 N6
  path: apps/api/src/test/ticket/board/board.route.test.ts:701
  evidence: Tes mengabaikan respons saat menambahkan kartu ke kolom selesai. Jika penambahan gagal, DELETE tetap bisa menghasilkan `BOARD_DONE_COLUMN` pada kolom kosong. Kasus ini dapat lulus tanpa membuktikan prioritas error saat kolom berisi kartu.
  fix: Periksa 201 dan pastikan kartu berada di kolom yang dimaksud sebelum setiap DELETE.

- id: F6
  severity: low
  rule: T06
  path: apps/api/src/test/ticket/board/board.fixture.ts:147
  evidence: Kueri PID baru berjalan setelah `FOR UPDATE` mengambil lock. Jika kueri tersebut gagal, `holdBoardLock()` keluar sebelum mengembalikan fungsi `release`, sehingga koneksi dan transaksi dapat tertinggal.
  fix: Tutup koneksi pada setiap kegagalan selama penyiapan holder, termasuk setelah lock berhasil diambil.

- id: F7
  severity: low
  rule: T06, BR17
  path: apps/api/src/test/ticket/board/board-clock.offset.suite.ts:25
  evidence: Offset 400 hari mempertahankan jam sistem. Jika tanggal Jakarta berganti antara pembacaan `businessToday` dan pemanggilan `getBoard`, kartu «Hari ini» menjadi terlambat dan tes dapat gagal meski layanan benar.
  fix: Tetapkan `TEST_CLOCK_AT` ke tengah hari Jakarta pada tanggal yang tetap jauh dari tanggal sistem.

Coverage: Saya meninjau seluruh delta slice T untuk `1c33bcd30066a46e505c6373452d278f95329f18` dan memeriksa kesepuluh temuan putaran pertama yang ditugaskan. Pemeriksaan mencakup lock dan urutan pemeriksaan di `board.service.ts`, business clock, pemecah seri urutan, pembersihan trigger, matriks N6, respons Requester, Dasbor IT, serta keadaan papan setelah judul tidak valid ditolak.

Limitations: Review ini statis. SHA mengacu pada informasi pengguna. Saya tidak menjalankan Git, tes, atau gate, dan tidak mengubah file.

## Dispositions (orchestrator)

All accepted; BE fix in the r3 batch.
- F1 medium — the ticket-writer races count only sessions in the `pg_blocking_pids` chain of the ticket-lock holder, and compare the whole board before and after.
- F2 medium — the ticket-lock holder helper watches holder failure while waiting for the lock, always releases, and awaits the holder and every started call before it rethrows.
- F3 medium — every N6 row asserts status and code, including `FORBIDDEN` for the guard and `VALIDATION_ERROR` for params.
- F4 medium — the Requester snapshot is taken before the board exists; the board is created through the endpoint (201), then the answers are compared.
- F5, F6, F7 low — assert the 201 card add before each DELETE; close the holder connection on any setup failure; fix `TEST_CLOCK_AT` at Jakarta noon on a fixed far date.

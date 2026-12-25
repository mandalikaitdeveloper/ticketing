# CODE review be r1, slice C1 (tests part 1) — ticket-kanban

- Reviewed commit: `4422b2336300abadcc7c5a6c7bc188bda3eb4b05` (branch `feature/ticket-kanban-be`), slice diff `/tmp/ticket-kanban/code/slice-C1.diff` (`c5e35a0d..4422b233`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Builder: Claude Code `claude-sonnet` (contract and be executors); orchestrator `claude-opus-5-5`
- Prompt: `/tmp/ticket-kanban/code/prompt-C1.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Fixture race C1 dapat melepas lock sebelum pemanggil yang diuji benar-benar menunggu. Suite juga belum membuktikan bahwa write board memeriksa ulang status dan keanggotaan setelah menunggu transaksi penulis tiket.

Findings:
- id: F1
  severity: medium
  rule: T07, T06
  path: apps/api/src/test/ticket/board/board.fixture.ts:149
  evidence: `waiting()` menghitung semua sesi dengan `wait_event_type = 'Lock'` di database. Sesi dari tiket lain bisa memenuhi ambang sebelum pemanggil AC39 mencapai lock board. Pada jalur gagal, baris 187–189 dan 207–209 melepas lock lalu melempar error tanpa menunggu pemanggil selesai. Write yang baru berjalan dapat bertabrakan dengan `afterEach`.
  fix: Hitung pemanggil yang terblokir oleh PID pemegang lock, termasuk rantai antreannya. Selalu lepas lock dan tunggu semua pemanggil selesai sebelum mengembalikan hasil atau error.

- id: F2
  severity: medium
  rule: D12, D14, T07
  path: apps/api/src/test/ticket/board/board-race.service.test.ts:27
  evidence: AC3 menahan lock tiket tanpa mengubah status atau helper. Race lainnya mempertemukan dua write board. Jika pembacaan helper dipindah sebelum lock tiket pada `board.service.ts:155–163`, suite ini tidak menangkap skenario Sari menunggu lock, penghapusan Sari commit, lalu write Sari lolos memakai keanggotaan lama. Pengujian yang ada juga tidak menjalankan skenario resolve yang commit saat write board menunggu.
  fix: Tambahkan dua race pada tiket yang sudah memiliki board. Commit penghapusan helper atau resolve saat write menunggu. Periksa `404 TICKET_NOT_FOUND` atau `409 BOARD_READ_ONLY` serta isi board setelahnya.

- id: F3
  severity: low
  rule: T01, BR17
  path: apps/api/src/test/ticket/board/board-read.service.test.ts:223
  evidence: Semua pengujian `getBoard` mengirim `now` eksplisit. Mengganti default `businessNow()` dengan waktu sistem akan tetap meloloskan suite, meski T8 dan `flow.md:58–60` menetapkan business clock.
  fix: Jalankan satu kasus dengan `TEST_CLOCK_AT` pada tanggal Jakarta yang berbeda dari waktu sistem. Panggil `getBoard` tanpa argumen `now`.

- id: F4
  severity: low
  rule: T01, BR14
  path: apps/api/src/test/ticket/board/board-read.service.test.ts:293
  evidence: Nama tes menyebut urutan `position`, `created_at`, lalu `id`. Semua posisi yang dibandingkan berbeda. Menghapus kedua pemecah seri dari `board.service.ts:48` tetap meloloskan tes.
  fix: Buat kolom dan kartu dengan posisi sama. Gunakan waktu pembuatan berbeda dan sepasang waktu identik untuk memeriksa kedua pemecah seri.

- id: F5
  severity: low
  rule: D13, T7
  path: apps/api/src/test/migration/ticket-board.migration.test.ts:213
  evidence: Tes posisi kartu mencoba `200`, `0`, dan `199`. CHECK yang keliru mengizinkan `-1` akan tetap lulus.
  fix: Masukkan kartu dengan posisi `-1`. Periksa SQLSTATE `23514` dan nama constraint `ticket_board_cards_position_range`.

- id: F6
  severity: low
  rule: D13
  path: apps/api/src/test/migration/ticket-board.migration.test.ts:285
  evidence: Nama tes mencakup pembuat kartu, tetapi dua kasusnya hanya menghapus pembuat board dan card assignee. `ON DELETE CASCADE` pada FK pembuat atau editor terakhir kartu dapat lolos selama nama FK tetap sama.
  fix: Gunakan orang berbeda sebagai pembuat dan editor terakhir kartu. Uji penghapusan masing-masing secara terpisah dan periksa nama FK yang menolak.

- id: F7
  severity: low
  rule: T06
  path: apps/api/src/test/ticket/board/board.fixture.ts:228
  evidence: Fungsi database dibuat sebelum blok `try`. Jika `CREATE TRIGGER` gagal, fungsi yang baru dibuat tertinggal karena `finally` belum aktif.
  fix: Lindungi pembuatan dan pembersihan kedua objek. Pastikan pembersihan fungsi tetap dicoba jika pembersihan trigger gagal.

Coverage: Empat file C1, `board.service.ts`, pola lock pada `work.service.ts` dan `ticket.service.ts`, dokumen board, plan T4 dan T7–T11 beserta N1–N8, serta bukti keamanan worker. Skenario yang diperiksa meliputi create ganda, batas kolom dan kartu, perpindahan tanda done, delete versus move, last-write-wins, scope asing, FK lintas board, serta write yang menunggu penulis tiket.

- Idempotency: n/a menurut keputusan S11.
- Race conditions: ditemukan F1–F2. Service mengambil lock tiket sebelum lock board. Penulis tiket dapat membuat write board menunggu, tanpa jalur balik ke lock board pada pola penulis yang diperiksa.
- N+1: tidak ditemukan pada service. Baca 200 kartu memakai query bulk. Renumber memakai satu statement per daftar. Jumlah statement diperiksa manual.
- A01 / API1 / API5 / API7: tidak ditemukan pada scope service. Scope baca diperiksa sebelum scope edit. Lookup memakai ID dan nomor tiket. Guard HTTP tercatat dalam laporan worker. SSRF dan tenant n/a.
- A02 / API8: tidak ditemukan pada C1. Batas body tercatat dalam laporan worker.
- A03: n/a, C1 tidak mengubah dependensi.
- A04: n/a, C1 tidak mengubah token atau kunci.
- A05: tidak ditemukan pada SQL yang diperiksa. Service memakai tagged template. Fixture `pg` mengikat data melalui parameter.
- A06 / API6: ditemukan celah verifikasi F1–F2 dan F5–F6 pada invariant serta skenario penyalahgunaan terkait.
- A07 / API2: n/a untuk perubahan autentikasi. Bukti 401 dan guard 403 berasal dari laporan worker.
- A08: ditemukan celah verifikasi F2 dan F5–F6. Bukti activity log setelah commit berasal dari laporan worker.
- A09: tidak ditemukan pada log produksi berdasarkan laporan worker. Deployment alerting di luar C1.
- A10: ditemukan jalur pembersihan tes pada F1 dan F7.
- API3: tidak ditemukan pada pemetaan DTO service. Validasi body ketat tercatat dalam laporan worker.
- API4: ditemukan celah pembuktian race pada cap di F1. Service memeriksa cap setelah lock.
- API9: sebelas endpoint tercatat di `api.md`. Postman di luar C1.
- API10: n/a, tidak ada panggilan pihak ketiga.

Limitations: Review statis untuk commit `4422b2336300abadcc7c5a6c7bc188bda3eb4b05` sesuai acuan pengguna. Hasil tes, gate, dan pemeriksaan mutasi berasal dari bukti worker. Route, controller, re-export schema, dan tes HTTP berada di luar C1, sehingga wiring dan cakupan 401/403 tidak diverifikasi langsung.

## Dispositions (orchestrator)

- F1 medium — accepted. BE fix: `waiting()` counts only sessions blocked by the holder PID (`pg_blocking_pids`); the helper always releases the lock and awaits the callers before it returns or throws.
- F2 medium — accepted. BE fix: two races on a ticket with a board — a helper removal, and a resolve, that commit while a board write waits; expect 404 `TICKET_NOT_FOUND` and 409 `BOARD_READ_ONLY`, board unchanged.
- F3–F7 low — accepted (cheap test fixes): default `businessNow()` case with `TEST_CLOCK_AT`; tie-break order cases; position `-1` CHECK; separate creator and editor FK cases; trigger helper cleanup.

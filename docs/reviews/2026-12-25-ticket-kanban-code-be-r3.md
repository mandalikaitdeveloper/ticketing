# CODE review be r3 (cap) — ticket-kanban

- Reviewed commit: `894039e0`, delta `1c33bcd3..894039e0` (`/tmp/ticket-kanban/code/r3.diff`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Prompt: `/tmp/ticket-kanban/code/prompt-r3.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Delta `894039e0` memperbaiki S-F1–S-F3, T-F3–T-F5, dan T-F7. Penyiapan holder kini menutup koneksi saat terjadi galat, tetapi pengamatan lock masih dapat melewatkan sesi baru dan penyiapannya kehilangan batas waktu.

Findings:
- id: F1
  severity: medium
  rule: T07
  path: apps/api/src/test/ticket/board/board.fixture.ts:158
  evidence: Poll membaca `pg_stat_activity` lewat koneksi holder yang masih berada dalam transaksi. PostgreSQL mempertahankan snapshot sesi sepanjang transaksi. Pada balapan resolve, `addCard` baru dimulai setelah poll menemukan waiter pertama. Jika Prisma membuka koneksi baru untuk `addCard`, PID itu tidak masuk snapshot dan poll dapat gagal meskipun kedua panggilan sudah mengantre.
  fix: Jalankan kueri rantai `pg_blocking_pids` dari koneksi pengamat dalam autocommit. Tutup koneksi pengamat setelah balapan.
- id: F2
  severity: low
  rule: T06
  path: apps/api/src/test/ticket/board/board.fixture.ts:144
  evidence: Holder tiket sebelumnya memakai transaksi Prisma dengan batas 20 detik. `openHolder` menunggu `connect()` dan `SELECT … FOR UPDATE` tanpa batas eksplisit. Jika lock tertahan sampai Bun menghentikan tes, blok penutupan koneksi belum tercapai dan holder masih dapat berjalan saat pembersihan fixture.
  fix: Tetapkan batas waktu koneksi dan `lock_timeout` yang berakhir sebelum batas waktu tes.
- id: F3
  severity: low
  rule: T07
  path: apps/api/src/test/ticket/board/board-race.service.test.ts:262
  evidence: Kedua balapan membandingkan DTO `getBoard().board`. Proyeksi layanan tidak memuat `TicketBoard.created_by_id` atau `TicketBoardColumn.updated_at`. Perubahan pada kolom tersebut dapat lolos dari pemeriksaan bahwa seluruh papan tetap sama.
  fix: Bandingkan baris papan, kolom, dan kartu yang tersimpan sebelum dan sesudah balapan.

Coverage: Saya meninjau seluruh delta dan mencocokkan kesepuluh disposisi ronde 2. Risiko A-F3, A-F4, dan B-F3 tetap ditutup. Keputusan Q15, Q17, Q18, dan S11 tetap berlaku.

Limitations: Review statis berdasarkan delta yang diberikan. SHA, perilaku lock saat dijalankan, dan hasil tes tidak diverifikasi secara independen. Saya tidak menjalankan Git, tes, atau gate, dan tidak mengubah file.

## Dispositions (orchestrator)

All accepted; BE fix, then one fix-only round r4 (`review-loop.md` step 7, Full).
- F1 medium — poll the `pg_blocking_pids` chain from a separate observer connection in autocommit (not the holder transaction, whose `pg_stat_activity` snapshot is fixed); close the observer after the race.
- F2 low — set a connect timeout and `lock_timeout` on the holder that end before the test timeout.
- F3 low — compare the stored rows of `ticket_boards`, `ticket_board_columns`, and `ticket_board_cards` before and after the ticket-writer races.

# DESIGN+PLAN review: bugfix/rev01-followups, commit 89bb1ef, round 1

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Author: claude:claude-opus-5-5. Stage: DESIGN+PLAN (Standard, flow §7).

## Reply of the reviewer (as received)

Verdict: CHANGES REQUESTED

Summary: **[Certain]** Desain dan rencana belum mencakup dua dampak penting: timestamp riwayat lama tetap memakai jam nyata, dan FK `uploader_id` dengan `ON DELETE RESTRICT` mengubah konsekuensi penghapusan person. Audit `NODE_ENV` juga belum menunjukkan semua entry point yang memuat konfigurasi.

Findings:

1. **severity: high** — `docs/plans/2026-12-17-rev01-followups.md:14,49`  
   T6 mencakup 15 penulis kode saat ini, tetapi perubahan hanya memberi timestamp bisnis pada baris baru. Riwayat yang sudah tersimpan memakai jam nyata. `summary.service.ts` membandingkan `ticket_changes.created_at` dengan `resolved_at` dan batas periode berbasis `businessNow()`; `it-calendar.service.ts` memakai timestamp riwayat untuk posisi bar. Dengan `TEST_CLOCK_AT` yang mundur, data historis dapat berada di masa depan relatif terhadap jam bisnis dan mengubah hasil ringkasan maupun kalender. Tambahkan aturan kompatibilitas untuk riwayat lama, atau batasi klaim BR25 dan ukur dampaknya pada pembaca tersebut. Sertakan kasus sebelum dan sesudah perubahan jam serta data riwayat lama dalam verifikasi.

2. **severity: high** — `docs/plans/2026-12-17-rev01-followups.md:47`; `docs/architecture/0012-person-retention.md`  
   Rencana menambahkan FK `uploader_id` ke `persons` dengan `ON DELETE RESTRICT`, tetapi tidak membahas kebijakan retensi/penghapusan person dari ADR 0012. Baris lampiran kini dapat menahan penghapusan person yang sebelumnya tidak ditahan oleh relasi lampiran. Putuskan dan dokumentasikan konsekuensinya terhadap penghapusan atau retensi person, lalu sesuaikan aksi FK atau aturan operasional sebelum mengunci migrasi.

3. **severity: medium** — `docs/plans/2026-12-17-rev01-followups.md:23,48`; `apps/api/prisma.config.ts`, `apps/api/scripts/`  
   Bukti cakupan `NODE_ENV` hanya menyebut tiga script tes dan dua job CI. Belum ada inventaris semua pemuat `env.ts`, termasuk konfigurasi Prisma dan script yang mengimpor modul aplikasi. Menghapus default memang membuat envalid menolak nilai yang hilang, tetapi rencana belum membuktikan bahwa semua entry point operasional menyediakan nilai tersebut atau bahwa command terkait tetap berjalan. Tambahkan audit entry point dan penetapan `NODE_ENV` untuk setiap command yang perlu memuat env. Pastikan deployment server dan worker tetap gagal tertutup jika nilainya hilang.

4. **severity: medium** — `docs/plans/2026-12-17-rev01-followups.md:51`  
   Pengukuran indeks belum menetapkan query serta parameter representatif dan pembanding yang adil. `EXPLAIN (ANALYZE, BUFFERS)` pada 50.000 tiket dan indeks sementara dapat menghasilkan keputusan yang menyesatkan bila selektivitas status, distribusi `updated_at`, statistik, atau kondisi awal tidak dicatat. Cantumkan SQL persis dari kedua daftar, volume dan distribusi data, `ANALYZE`, rencana dan buffer sebelum/sesudah, serta ambang keputusan yang terukur. Jangan menjadikan penghilangan sort atau seq scan sebagai syarat tunggal; bandingkan biaya dan waktu pada kedua query.

5. **severity: low** — `docs/plans/2026-12-17-rev01-followups.md:47`  
   Uji migrasi menyebut baris lampiran untuk tiket baru dan balasan, tetapi tidak menetapkan kasus batas ketika data sumber tidak cocok atau tidak menghasilkan pemilik. Karena migrasi menetapkan `NOT NULL`, pastikan pengujian juga memverifikasi jumlah baris yang tidak ter-backfill, relasi `reply_id` yang valid, FK dan aksi `RESTRICT`, serta indeks. Sertakan jumlah hasil backfill yang diperiksa sebelum menerapkan `SET NOT NULL`.

Coverage:

- **[Certain]** Membaca `.agents/prompt-review.md`, `AGENTS.md`, diff desain, plan, keputusan Rev.01, PRD, dan instruksi posisi/ownership di plan.
- **[Certain]** Mencocokkan guard origin, CORS, validator env, penulis `ticket_changes`, pembaca timestamp di summary dan kalender, serta pembuat/validator migration test yang direncanakan.
- **[Certain]** Menilai urutan task, verifikasi yang dicantumkan, penggunaan satu worktree untuk BE/FE secara berurutan, Execution Context, dan penetapan QA.
- **[Certain]** Tidak menjalankan tes atau gate, sesuai instruksi.

Limitations:

- **[Certain]** Saya tidak dapat mengonfirmasi perilaku runtime atau hasil migrasi karena review ini read-only dan tes/gate dilarang.
- **[Certain]** Daftar semua entry point dan seluruh pembaca timestamp perlu dituntaskan oleh penulis sebelum implementasi; temuan di atas menunjukkan celah yang terlihat dari berkas yang diperiksa.
## Dispositions

1. Accepted. N4 limits BR25 to rows written after the change and states the test-time rule (later than the newest stored row, or fresh data). BR25 and the Rev.01 test clock note say the same. T6 adds a case with an old real-clock row.
2. Accepted in part. The FK adds no new hold: the uploader is always the reply sender or the ticket requester, and `ticket_replies.sender_id` and `tickets.requester_id` are FKs with `RESTRICT` already (`apps/api/prisma/schema.prisma:314,423`). No person delete path exists in `apps/api/src`. The file `docs/architecture/0012-person-retention.md` does not exist; ADR 0012 (`0012-person-directory-and-roles.md`) keeps the retention job open. N6 records this and the rule for that future job. `RESTRICT` stays.
3. Accepted. The change brief lists every entry point that loads `config/env.ts` (server, worker, two scripts) and how each gets `NODE_ENV`. T5 runs each without and with the value.
4. Accepted. N5 fixes the data volume and distribution, the parameters, the exact SQL capture, `ANALYZE`, median of 5 runs, and the threshold (at least 30 % and 5 ms).
5. Accepted. T4 Verification checks zero null rows, the FK action, the index, and a counted error before `SET NOT NULL`.

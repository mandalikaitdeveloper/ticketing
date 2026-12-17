# DESIGN+PLAN review: bugfix/frm-audit-gaps, commit 24d477e, round 1

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Author: claude:claude-opus-5-5. Stage: DESIGN+PLAN (Standard, flow §7).

## Reply of the reviewer (as received)

Verdict: CHANGES REQUESTED

Summary: **[Certain]** Akar masalah C1 dan jalur log C3 sesuai kode, dan pemeriksaan ekstensi tetap memakai jenis berkas dari konten. Namun, nama kosong atau hanya berisi path lolos sebagai lampiran karena fallback `cleanFileName` menambahkan ekstensi; rencana juga belum memastikan tes C1 melewati controller yang saat ini mengirim `new Date()`.

Findings:

1. **medium** — `docs/plans/2026-12-17-frm-audit-gaps.md:49`  
   T6 berencana memperluas `clock-default.offset.test.ts`, tetapi suite itu menguji service secara langsung. Controller summary dan dashboard mengirim `new Date()` secara eksplisit, sehingga tes default service tidak akan menangkap jalur yang gagal.  
   **Fix:** Tambahkan verifikasi request melalui route untuk counter, summary, dashboard, dan kalender dalam proses dengan `TEST_CLOCK_AT`; pastikan respons membuktikan waktu bisnis dipakai tanpa `now` yang diberikan pemanggil.

2. **medium** — `docs/plans/2026-12-17-frm-audit-gaps.md:59`; `apps/api/src/lib/document-file.ts:48-50,59-64`  
   N2 menyatakan nama tanpa ekstensi ditolak, tetapi `cleanFileName` mengubah nama kosong menjadi `lampiran.<ekstensi-kind>` sebelum pemeriksaan. Nama kosong, `"."`, `".."`, atau nama yang hanya berisi pemisah path dapat lolos.  
   **Fix:** Validasi ekstensi dari nama dasar sebelum fallback nama tampilan, dan tambahkan kasus nama kosong serta nama path-only pada AC67 atau tes yang dirujuknya. Nama seperti `a.pdf.txt` memenuhi aturan ekstensi terakhir `.txt` untuk konten teks; putuskan dan dokumentasikan apakah ekstensi ganda memang diizinkan.

3. **low** — `docs/plans/2026-12-17-frm-audit-gaps.md:73-74`  
   Execution Context mencatat effort `medium` untuk reviewer DESIGN+PLAN, padahal prompt review menetapkan rekomendasi effort `high` untuk tahap tersebut.  
   **Fix:** Catat effort yang benar-benar dipakai dan selaraskan dengan ketentuan review.

Coverage: Membaca `.agents/prompt-review.md`, `AGENTS.md`, `CLAUDE.md`, `docs/team.md`, `docs/product-context.md`, ADR 0021, diff yang diberikan, plan, dokumen modul ticket reply, ticket automation, auth, dan it-calendar. Memeriksa pemakaian waktu di modul ticket dan it-calendar, jalur upload pada `document-file.ts` dan `attachment.shared.ts`, logger permintaan, serta logging SSO, error handler, dan rate limiter.

Limitations: Tidak mengedit berkas, menjalankan tes, atau menjalankan gate. **[Certain]** C1 mencakup counter dan summary, tiga kartu dashboard, serta perbandingan waktu kalender. Pemakaian `new Date()` lain yang ditemukan terkait waktu autentikasi, retensi, atau cap waktu audit; tidak tampak sebagai perbandingan bisnis tiket dalam cakupan ADR 0021. **[Certain]** SSO service/controller, error handler, dan rate limiter yang diperiksa tidak menulis URL callback atau query ke log; redaksi query di `requestLogger` menutup jalur kebocoran yang diminta.
## Dispositions

1. Fixed: T6 Verification now requires route-level cases in the `TEST_CLOCK_AT` child process.
2. Fixed: N2 reads the extension from `baseFileName` before the fallback; AC67 adds the path-only name and the double extension `a.pdf.txt` (last extension counts).
3. Fixed: Execution Context records that the user chose medium and that the prompt proposes high.

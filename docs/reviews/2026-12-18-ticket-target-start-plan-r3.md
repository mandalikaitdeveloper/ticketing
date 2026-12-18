# PLAN review r3 — ticket-target-start

- Reviewed commit: `4aab46a61ec3d3e9a0d762119970120b0cbaa8bf` (delta from `6805bf0`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`
- Note (ARC): this round is void. The fix script of r2 failed on a bad search string, and the commit and the launch ran anyway. The delta was empty, so the reviewer repeated the r2 findings.

## Reply

Verdict: REVISE  
Summary: [Certain] Commit `4aab46a` memuat file rencana yang identik dengan versi `6805bf0`. Kelima temuan putaran kedua masih terbuka, termasuk F1 dengan severity high.

Findings:

- id: F1  
  severity: high  
  rule: L115, L121  
  path: docs/plans/2026-12-18-ticket-target-start.md:42  
  evidence: T7 mewajibkan suite tiket lulus setelah respons mendapat `start_at`. N3 belum mencantumkan `ticket.suggestion.service.test.ts`, yang memeriksa objek respons lengkap.  
  fix: Masukkan suite tersebut ke T7 dan N3. Verifikasi bahwa `start_at` sama dengan `now` yang diberikan tes.

- id: F2  
  severity: medium  
  rule: L007  
  path: docs/plans/2026-12-18-ticket-target-start.md:72  
  evidence: N10 memeriksa bahwa proposal terlambat mempertahankan finish manual. Pemeriksaan pesan kesalahan urutan untuk AC88 masih hilang.  
  fix: Tetapkan finish manual 16:00, lalu pindahkan start ke 17:00. Pastikan finish tetap 16:00 dan pesan kesalahan urutan muncul.

- id: F3  
  severity: medium  
  rule: L007  
  path: docs/plans/2026-12-18-ticket-target-start.md:69  
  evidence: N7 memakai dua perubahan jadwal paralel untuk AC92 dan AB20. AB20 mensyaratkan staf memulai tiket sebelum admin mengirim versi lama.  
  fix: Pertahankan kasus paralel AC92. Untuk AB20, simpan versi awal, jalankan `startTicket`, lalu kirim perubahan dengan versi awal. Periksa respons 409 dan keadaan tiket.

- id: F4  
  severity: medium  
  rule: L007  
  path: docs/plans/2026-12-18-ticket-target-start.md:49  
  evidence: Verifikasi T14 dapat lulus meskipun dua kombinasi prioritas dan `start_at` memakai query key proposal yang sama.  
  fix: Untuk tiket yang sama, ubah prioritas dan `start_at` secara terpisah. Pastikan setiap perubahan menghasilkan query key berbeda.

- id: F5  
  severity: low  
  rule: L034  
  path: docs/plans/2026-12-18-ticket-target-start.md:54  
  evidence: `grep -n "reload"` cocok dengan instruksi T19 sendiri sehingga dapat lulus ketika bagian `## Release note` belum ada.  
  fix: Batasi pencarian pada isi `## Release note`. Periksa instruksi untuk memuat ulang tab sebelum penugasan berikutnya.

Coverage: Saya memeriksa lima disposisi dan mengonfirmasi path rencana, ulasan sebelumnya, serta delta dengan `ls`. Kedua commit menunjuk blob rencana yang sama, `90b45e9ac7ae84f8a2d57315be2f66d2ad6128da`.

Limitations: Delta berukuran nol byte sehingga tidak ada perubahan baru untuk diperiksa. Sesuai cakupan, saya tidak membaca ulang seluruh rencana atau menjalankan tes dan gate.
## Dispositions (ARC)

Same as r2 (all accepted). The fixes are in the r4 commit.

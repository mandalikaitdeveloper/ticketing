# PLAN review r2 — ticket-target-start

- Reviewed commit: `6805bf065e38ad10e87eeb7a41e8f087ec352e3e` (delta from `b42b47b`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`

## Reply

Verdict: REVISE  
Summary: [Certain] T7 menambah `start_at` pada respons, tetapi mewajibkan suite lama lulus sebelum ekspektasinya diperbarui. Delta juga menghilangkan beberapa pemeriksaan perilaku yang membedakan hasil benar dari hasil keliru.

Findings:

- id: F1  
  severity: high  
  rule: L115, L121  
  path: docs/plans/2026-12-18-ticket-target-start.md:42  
  evidence: T7 menjalankan seluruh `src/test/ticket/`. Di `ticket.suggestion.service.test.ts:39–41`, `toEqual` mengharuskan objek persis tanpa `start_at`. N3 tidak mencantumkan suite ini. T9 baru mengerjakannya setelah T8, sedangkan T8 bergantung pada T7. Temuan F2 putaran pertama masih terbuka.  
  fix: Masukkan suite proposal ke T7 dan N3. Perbarui ekspektasi objek lengkap agar memeriksa `start_at` terhadap waktu `now` yang diberikan tes.

- id: F2  
  severity: medium  
  rule: L007  
  path: docs/plans/2026-12-18-ticket-target-start.md:72  
  evidence: N10 memeriksa bahwa proposal terlambat tidak menimpa finish manual. Delta menghapus pemeriksaan bahwa dialog menandai finish tersebut ketika start melewatinya. AC88 mensyaratkan kedua perilaku.  
  fix: Di tes dialog, tetapkan finish manual 16:00 lalu pindahkan start ke 17:00. Periksa bahwa 16:00 tetap tampil dan dialog menandai kesalahan urutan.

- id: F3  
  severity: medium  
  rule: L007  
  path: docs/plans/2026-12-18-ticket-target-start.md:69  
  evidence: N7 menggunakan dua perubahan jadwal paralel untuk AC92 dan AB20. AB20 mensyaratkan staf memulai pekerjaan sebelum admin mengirim versi lama. Dua perubahan jadwal tidak menguji transisi itu.  
  fix: Pertahankan kasus paralel AC92. Untuk AB20, simpan versi awal, jalankan `startTicket`, lalu kirim perubahan start memakai versi awal. Periksa penolakan versi usang dan keadaan setelah penolakan.

- id: F4  
  severity: medium  
  rule: L007  
  path: docs/plans/2026-12-18-ticket-target-start.md:49  
  evidence: T14 menghapus pemeriksaan bahwa query key proposal mencakup prioritas dan `start_at`. Pemeriksaan argumen HTTP dapat lulus meski dua jadwal memakai entri cache yang sama. `ticket.queries.test.ts:8–11` hanya memeriksa key untuk query lain.  
  fix: Tambahkan assertion pada T14 bahwa perubahan `start_at` atau prioritas menghasilkan query key proposal yang berbeda untuk tiket yang sama.

- id: F5  
  severity: low  
  rule: L034  
  path: docs/plans/2026-12-18-ticket-target-start.md:54  
  evidence: Perintah `grep -n "reload"` pada T19 cocok dengan instruksi T19 sendiri. Pemeriksaan tetap berhasil ketika bagian `## Release note` belum ada.  
  fix: Batasi pemeriksaan pada isi bagian `## Release note`. Pastikan bagian itu meminta pengguna memuat ulang tab sebelum penugasan berikutnya.

Coverage: Saya mencocokkan seluruh 15 disposisi putaran pertama dengan delta pada commit `6805bf065e38ad10e87eeb7a41e8f087ec352e3e`. Saya memeriksa dependensi, ownership, script paket, dan pemetaan verifikasi. Saya memakai `ls` untuk memeriksa 67 jalur eksplisit. Empat jalur yang belum ada merupakan keluaran tugas yang direncanakan.

Limitations: Review bersifat statis dan terbatas pada delta. Sesuai permintaan, saya tidak menjalankan tes atau gate dan tidak mengubah file.
## Dispositions (ARC)

All accepted.

- F1 — T7 owns `ticket.suggestion.service.test.ts` (exact-object expectations gain `start_at`); N3 lists it.
- F2 — N10 adds the AC88 flag: manual 16:00 stays and the order message shows when the start moves to 17:00.
- F3 — N7 splits AC92 (parallel writes) from AB20 (`startTicket`, then a stale start change gives 409 and changes nothing).
- F4 — T14 asserts a distinct suggestion query key per priority and `start_at` (`ticket.queries.ts:35` builds it).
- F5 — T19 checks only the body of `## Release note`.

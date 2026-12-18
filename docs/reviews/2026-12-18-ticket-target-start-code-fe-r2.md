# CODE review fe r2 — ticket-target-start

- Reviewed commit: `097c0d5` (delta from `35d2056`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`

## Reply

Verdict: REVISE  
Summary: [Certain] F1–F4, F6, dan F7 sudah diperbaiki. F5 masih terbuka pada dialog edit karena kegagalan usulan dapat memaksa admin mengisi ulang target selesai yang sudah tersimpan.

Findings:

- id: F5  
  severity: medium  
  rule: BR31, AC89, T15  
  path: `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:121`  
  evidence: Setelah admin memilih “Gunakan usulan”, selesai menjadi otomatis. Jika usulan berikutnya gagal atau kosong, `dropAutomaticFinish()` mengosongkan kedua kolom, meskipun tiket memiliki selesai tersimpan. Saat admin menyimpan perubahan prioritas saja, `changedTarget()` menganggap tanggal kosong sebagai perubahan dan menolak penyimpanan. Tes pengosongan hanya mencakup penugasan baru.  
  fix: Saat membuang usulan otomatis, pulihkan tanggal dan jam dari `previous`. Uji bahwa perubahan prioritas tetap dapat disimpan tanpa `target_at` setelah usulan gagal atau kosong.

Coverage: [Certain] Delta mencakup permintaan `now` baru, acuan jadwal tersimpan dan jadwal kosong, validasi selesai terhadap waktu sekarang, serta perlindungan nilai manual. Tipe keluaran memakai DTO bersama. Label dan pesan validasi memakai istilah “selesai”. Teks “Tidak ada usulan target. Isi target sendiri.” sesuai untuk respons sukses dengan `suggested_at: null`. `ui.md` menetapkan pesan “Usulan tidak dapat dimuat” untuk kegagalan permintaan.

Limitations: Review statis menggunakan delta `35d2056..097c0d5`. Git, tes, dan gate tidak dijalankan sesuai instruksi.
## Dispositions (ARC)

- F5 (medium) — accepted. Fix dispatch to FE: restore the stored finish in an edit dialog when an automatic finish is dropped.
- The new text "Tidak ada usulan target. Isi target sendiri." is accepted; the records task T19 adds it to ui.md.

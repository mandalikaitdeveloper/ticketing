# CODE review fe r1 — ticket-target-start

- Reviewed commit: `35d205666e85b8969839a1532fc53c7c1f64064d` (fe track, diff from fork `f423ea7`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`

## Reply

Verdict: REVISE  
Summary: [Certain] Dialog dapat memakai usulan dari permintaan lama, menghitung usulan dari waktu yang salah, dan mengirim target selesai yang sudah lewat. Ketiga masalah muncul pada alur yang sah dan belum tertangkap oleh tes.

Findings:

- id: F1  
  severity: medium  
  rule: BR31, N4, N10, FQ01  
  path: `apps/web/src/features/ticket/use.ticket.ts:33`  
  evidence: Pada urutan `now → scheduled → now`, permintaan ketiga memakai kembali promise permintaan pertama. Jika menit berganti, jawaban pertama masih memakai waktu server yang lama. Tes di `assignment-dialog.test.tsx:312–320` justru mengharapkan dua panggilan dan menerima jawaban pertama sebagai hasil terakhir. Sequence counter melindungi callback, tetapi kedua callback menerima jawaban yang sama.  
  fix: Pastikan pemilihan `now` yang baru memperoleh waktu acuan baru. Uji tiga permintaan dengan waktu server berbeda dan selesaikan jawabannya dalam urutan terbalik.

- id: F2  
  severity: medium  
  rule: BR28, BR30, ADR 0024 keputusan 5  
  path: `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:131`  
  evidence: Staf boleh mulai bekerja sebelum jadwal. Jika admin kemudian mengubah prioritas, `startEditable` bernilai `false`. Dialog menghilangkan `start_at` meskipun tiket memiliki jadwal tersimpan. Server menghitung usulan dari waktu permintaan. Sebaliknya, pada tiket lama yang masih `new` dengan start kosong, baris 132 menghentikan permintaan usulan saat prioritas berubah.  
  fix: Tentukan acuan dari nilai jadwal, terpisah dari izin mengeditnya. Kirim waktu tersimpan secara utuh untuk jadwal yang dipertahankan. Untuk tiket lama tanpa jadwal, minta usulan tanpa `start_at`. Uji kedua kasus.

- id: F3  
  severity: medium  
  rule: BR26, AC81, N4  
  path: `apps/web/src/features/ticket/assignment-form.schema.ts:104`  
  evidence: Pada tiket `new` dengan target selesai kemarin, admin dapat memilih “Mulai sekarang” tanpa mengubah selesai. `changedTarget` melewati nilai tersimpan pada baris 57. `targetOrderError` juga langsung keluar untuk `now`. Form mengirim perubahan yang menurut kontrak harus ditolak server dengan 422. Tes `the mode now has no order error` mengasumsikan selesai selalu sudah diperiksa.  
  fix: Untuk `now` pada tiket `new`, bandingkan target selesai efektif dengan waktu sekarang, termasuk saat selesai tetap memakai nilai tersimpan. Uji bahwa pesan muncul dan mutasi tidak terkirim. Pertahankan pengecualian Q10 setelah pekerjaan dimulai.

- id: F4  
  severity: medium  
  rule: BR31, N4, AC88  
  path: `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:106`  
  evidence: Saat usulan sedang dimuat, mengetik selesai manual menaikkan sequence. Jawaban untuk prioritas dan jadwal yang masih aktif kemudian dibuang pada baris 136. Nilai manual aman, tetapi admin kehilangan helper dan tombol “Gunakan usulan”. Tes pada `assignment-dialog.test.tsx:275` hanya memeriksa nilai manual dan hilangnya indikator pemuatan.  
  fix: Saat selesai diedit, ubah sumber menjadi `manual`. Pertahankan permintaan untuk kombinasi prioritas dan mulai yang sama. Uji bahwa jawabannya muncul sebagai helper dan baru mengubah selesai setelah tombol dipilih.

- id: F5  
  severity: medium  
  rule: BR31, AC89, N10  
  path: `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:146`  
  evidence: Setelah usulan otomatis pertama mengisi selesai, kegagalan usulan kedua hanya mengatur `proposalIssue`. Target otomatis lama tetap dapat disimpan untuk prioritas baru. Respons sukses dengan `suggested_at: null` juga meninggalkan target lama, bahkan tanpa pesan. Tes AC89 pada `assignment-dialog.test.tsx:286` memulai kasus dari kolom kosong.  
  fix: Jika usulan terbaru gagal atau kosong, hapus nilai otomatis yang berasal dari permintaan sebelumnya dan tampilkan petunjuk pengisian manual. Pertahankan nilai yang sudah dipilih manual. Uji urutan sukses lalu gagal dan sukses lalu `null`.

- id: F6  
  severity: low  
  rule: FT02, FF02  
  path: `apps/web/src/features/ticket/assignment-form.schema.ts:49`  
  evidence: `StartRequest` mendeklarasikan ulang literal mode serta tipe `planned_start_at` untuk payload. Tipe lokal ini dapat tetap lolos kompilasi jika kontrak bersama menambah mode.  
  fix: Turunkan tipe keluaran konverter dari field DTO input bersama. Pertahankan field khusus UI, seperti `start_date` dan `start_time`, di skema form.

- id: F7  
  severity: low  
  rule: T15, `ui.md` bagian “Assignment dialogs”  
  path: `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:241`  
  evidence: Dua kontrol selesai masih berlabel “Tanggal Target” dan “Jam Target”. Wireframe baru secara eksplisit memakai “Tanggal selesai” dan “Jam selesai” untuk membedakan kedua pasangan input.  
  fix: Selaraskan label, pesan validasi, dan pencarian berdasarkan nama aksesibel di tes dengan istilah “mulai” dan “selesai”.

- id: F8  
  severity: low  
  rule: T16, kebijakan verifikasi UI  
  path: `docs/plans/2026-12-18-ticket-target-start.md:51`  
  evidence: T16 meminta bukti visual detail dan dialog pada lebar 1280 px dan 390 px. Laporan builder pada `/tmp/target-start/fe-1.out:39` mencatat `visual: pending orchestrator`.  
  fix: Lengkapi bukti untuk kedua layar pada kedua lebar. Pada 390 px, periksa pasangan input terjadwal, pesan validasi, dan keterjangkauan tombol simpan saat dialog digulir.

Coverage: [Certain] Seluruh 19 file dalam diff diperiksa, mencakup delapan file fitur, sepuluh file tes atau fixture, dan bukti keamanan T17. Acuan mencakup dokumen assignment, ADR 0024, T14–T17, N2/N3/N4/N6/N10, katalog F*, DS-*, kebijakan pengujian, serta kedua checklist review. Gating `assign` dan `change_start` sesuai. Payload assign mengirim mode, dan edit yang mempertahankan jadwal menghilangkan kedua kunci mulai. Ketiga mutasi menginvalidasi detail, antrean, riwayat, dan prefiks kalender yang cocok dengan `[IT_CALENDAR_KEY, "entries", params]`. Detail mempertahankan jadwal setelah pekerjaan dimulai dan menempatkan “Lewat Target” pada selesai. Nama hari tetap menyatakan waktu WIB yang benar. Label riwayat “Target Selesai” membedakannya dari “Target Mulai”. Melewati permintaan usulan untuk `project` dan `procurement` sesuai BR28 dan N10. Semua file fitur yang berubah memiliki cakupan langsung atau melalui tes dialog dan detail.

Coverage integritas dan OWASP: **Idempotensi — not found** untuk duplikasi dari klik ganda pada dialog yang sama. Ref menahan submit kedua dan payload membawa versi tiket. **Race — found** pada F1 dan F4. **N+1 — not found** saat menampilkan satu halaman riwayat. Komponen memformat seluruh baris dari satu hasil query. Untuk delta frontend, **found** pada A06 untuk validasi hasil perubahan dan A10 untuk kegagalan usulan. **Not found** pada A01, A05, A08, API1, API3, API4, API5, dan API7 dalam kode klien yang diperiksa. **N/a** pada A02, A03, A04, A07, A09, API2, API6, API8, API9, dan API10. Penegakan izin, pembatasan laju, dan integritas transaksi server berada di track BE.

Limitations: Review ini statis dan menggunakan diff yang diberikan. Git, tes, gate, dan browser tidak dijalankan. Hasil eksekusi T17 berasal dari laporan builder. Penolakan versi usang oleh server, constraint basis data, serta tampilan aktual pada kedua lebar belum diverifikasi secara independen.
## Dispositions (ARC)

- F1–F5 (medium) — accepted. Fix dispatch to FE.
- F6 (low) — accepted (cheap): derive the converter output type from the shared input DTO.
- F7 (low) — accepted: the finish inputs follow ui.md ("Tanggal Selesai", "Jam Selesai"), title case like "Tanggal Mulai".
- F8 (low) — accepted, owner orchestrator: the browser evidence needs the user's yes (testing policy). Tracked for QA T22.

# Review: ticket-holiday-category — DESIGN r1

Reviewed commit: `b247559` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `medium` (roster answer of the task brief), `codex exec -s read-only`, two slices run in parallel
Author: Claude Code `claude-opus-5-5` (positions SA and ARC, holder Mikael) · Prompts: `/tmp/ticket-holiday-category/review/design-r1-A.spec.txt` (holiday + ADR 0017), `design-r1-B.spec.txt` (category)

## Slice A — holiday and ADR 0017 (reviewer reply, verbatim)

Verdict: REVISE  
Summary: **[Likely]** Ada satu konflik antara aturan peringatan BR13 dan perilaku layar saat daftar tahun yang dipilih kosong. Desain lain yang ditinjau konsisten dengan kriteria dan contoh yang tersedia.

Findings:
- id: F1
  severity: medium
  rule: BR13
  path: docs/modules/holiday/ui.md:63
  evidence: Baris ini menyatakan peringatan disembunyikan saat daftar kosong. BR13 di `docs/modules/holiday/README.md` mengharuskan peringatan untuk tahun berjalan dan, sejak 1 Oktober, tahun berikutnya yang belum memiliki hari libur. Saat IT Admin memilih tahun kosong seperti 2028, respons tetap dapat memuat `missing_years` untuk 2026 atau 2027, tetapi layar menyembunyikannya. Baris 172 juga menyebut empty state menggantikan peringatan untuk tahun yang sama.
  fix: Tampilkan peringatan dari `missing_years` terlepas dari isi tahun terpilih. Biarkan empty state menjelaskan bahwa tahun terpilih tidak memiliki hari libur.

Coverage: Saya memeriksa README, UI, API, data, flow, dan ADR 0017; mencocokkan hubungan BR/AC, konsumen endpoint, sumber data elemen UI, izin, tanggal contoh, batas baca, transaksi, batas lapisan, dan kompatibilitas ADR 0015. Saya juga memeriksa aturan dokumentasi serta bagian relevan FRM-IT-03 dan draf SA.
Limitations: Saya tidak menjalankan tes atau mengubah berkas, sesuai instruksi. Saya tidak meninjau dokumen slice category kecuali rujukan yang muncul pada dokumen holiday.
### Dispositions (slice A)

- F1 (medium, BR13): **accepted**. The warning now follows `missing_years` whatever year the Tahun select shows, and the empty state is independent (`ui.md` Elements row "Warning", States note). Fixed in `c3c6846`.

## Slice B — category (reviewer reply, verbatim)

Verdict: REVISE  
Summary: **[Certain]** Slice B cocok dengan aturan kategori yang disepakati dan endpoint-nya memiliki konsumen UI. Namun, desain melewatkan batas 999 pada nomor urut otomatis dan tidak menjelaskan cara membatasi race saat `activate` mengubah jumlah kategori aktif.

Findings:
- id: F1
  severity: medium
  rule: D14
  path: docs/modules/category/flow.md:22
  evidence: Baris 22 menyatakan `activate` tidak perlu lock karena tidak dapat melanggar aturan set. Jika 100 kategori sudah ada dan hanya satu yang aktif, `activate` dapat membuat jumlah kategori aktif menjadi nol ketika `deactivate` berjalan: `deactivate` menghitung dua kategori aktif, lalu `activate` menonaktifkan kategori lain sebelum `deactivate` berkomitmen. Hasilnya tidak ada kategori aktif, melanggar BR6.
  fix: Serialisasi `activate` dengan `deactivate` memakai lock set yang sama, lalu hitung dan validasi jumlah aktif di dalam transaksi sebelum mengaktifkan kategori.

- id: F2
  severity: medium
  rule: BR4, D13
  path: docs/modules/category/flow.md:26
  evidence: Saat nomor urut tertinggi adalah 999, aturan pada baris 26 menetapkan nomor otomatis sebagai nilai tertinggi ditambah satu, “capped at 999”. Baris 42 juga membatasi nilai eksplisit hingga 999. Keduanya membuat kategori baru mendapat nomor 1000 atau duplikat nomor 999; desain tidak menyebut hasil yang harus diberikan.
  fix: Tetapkan hasil saat nomor 999 sudah terpakai—misalnya tolak penambahan tanpa nomor dengan 409—dan samakan aturan API serta flow.

Coverage: **[Certain]** Saya memeriksa README kategori (BR/AC, klarifikasi, asumsi, SOP, delta), UI, API, data, flow, serta konteks terbatas holiday README, aturan D14, model Prisma, migrasi S1, dan `resetDatabase()`.  
Limitations: **[Certain]** Saya tidak memeriksa teks FRM-IT-03 atau SA draft di `/tmp`, dan tidak memeriksa semua dokumen aturan, karena akses yang tersedia hanya pada workspace. Saya tidak menjalankan tes sesuai instruksi.
### Dispositions (slice B)

- F1 (medium, D14): **rejected**. `activate` sets `is_active = true` on one row (`flow.md` → Activate). It never sets another row to inactive, so it can only raise the count of active rows. The scenario "activate menonaktifkan kategori lain" has no path in the design. A deactivate that runs at the same time counts the active rows under the set lock; a parallel activate can only make that count higher, so BR6 still holds. The two writes that can lower the set rules (add for the cap, deactivate for the last active) take the lock (`flow.md` → Set lock).
- F2 (medium, BR4): **accepted as a clarification**. "Capped at 999" meant: the new category gets 999 when the highest is 999, and equal numbers are allowed (BR4, A1). The text now says so in BR4, `api.md`, `flow.md`, and `SOP decisions`. Fixed in `c3c6846`.

Candidate lessons: none. F1 of slice B rests on a misread scenario, not on a doc gap. The reviewer sandbox could not read `/tmp` (slice B Limitations); slice A read it. Round 2 sends the delta only.

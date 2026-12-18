# CODE review branch r1 — ticket-target-start

- Reviewed commit: `9e1bd3ef87518bb06b3a8212bdd2a1600698567b` (whole branch, diff from merge base `a8e4f07`, apps and packages)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`; coordinated by QA (Mikael)

## Reply

Verdict: REVISE  
Summary: **[Certain]** Dua temuan medium masih terbuka pada `9e1bd3ef`. Setelah staf memulai pekerjaan lebih awal, kalender dapat tetap menampilkan jadwal lama. API juga menerima waktu ber-offset yang setelah normalisasi berada di luar kontrak respons.

Findings:

- id: F1  
  severity: medium  
  rule: FD05, AC85  
  path: `apps/web/src/features/ticket/work/use.work.ts:48`  
  evidence: Buka kalender yang memuat tiket terjadwal 12 Januari. Buka detail, pilih **Mulai Proses** pada 11 Januari, lalu segera kembali ke kalender. Mutasi S6 memanggil `saved`, yang menginvalidasi kueri tiket dan penghitung. Invalidasi `[IT_CALENDAR_KEY, "entries"]` hanya ada pada mutasi penugasan S5. Loader kalender memakai `staleTime: "static"` dan kueri komponen menganggap data segar selama 60 detik. Kalender dapat tetap menampilkan **Dijadwalkan** mulai 12 Januari, meskipun API sudah menghitung **Diproses** mulai 11 Januari.  
  fix: Invalidasi entri kalender setelah mutasi S6 yang mengubah bar. Uji AC85 dengan cache kalender yang sudah terisi sebelum `start` berhasil.

- id: F2  
  severity: medium  
  rule: H01, H02, H04  
  path: `packages/shared/src/lib/boundary.ts:55`  
  evidence: `zDateTime` memeriksa tahun pada teks masukan sebelum menerapkan offset. Untuk usulan tiket `project`, `0100-01-01T00:00:00+07:00` lolos dan menghasilkan echo `0099-12-31T17:00:00.000Z`. Parser respons `zDate` menolak tahun `0099` karena `Date.UTC(99, …)` memakai tahun 1999. Guard pada `ticket.service.ts:437` hanya memeriksa batas atas. Pada jalur tulis, `9999-12-31T22:00:00-03:00` dan target satu jam sesudahnya juga lolos validasi jadwal. Keduanya menjadi tahun UTC 10000, yang tidak dapat direpresentasikan oleh kontrak JSON respons.  
  fix: Validasi representasi UTC hasil normalisasi terhadap rentang parser respons untuk `start_at`, `planned_start_at`, dan `target_at`. Uji kedua batas melalui input ber-offset. Untuk setiap respons sukses, periksa JSON hasil serialisasi dengan skema respons bersama.

- id: F3  
  severity: low  
  rule: BR31  
  path: `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:162`  
  evidence: Pada dialog edit, target tersimpan dibuka dalam mode `manual`. Jika API menjawab `suggested_at: null`, `dropAutomaticFinish()` mengembalikan `false`. Dialog tidak menampilkan “Tidak ada usulan target. Isi target sendiri.” seperti yang dinyatakan dalam catatan implementasi `assignment/ui.md`.  
  fix: Setel `proposalIssue` ke `"empty"` untuk setiap respons kosong yang masih aktif. Pertahankan target manual dan uji pesan serta nilai field dalam satu kasus.

- id: F4  
  severity: low  
  rule: BR32  
  path: `apps/web/src/features/ticket/components/ticket-history.tsx:54`  
  evidence: API menerima perubahan `planned_start_at` dari `10:00:00.100` ke `10:00:00.900` pada tanggal dan zona yang sama. Riwayat menyimpan kedua nilai. Namun, `ParseDateSeconds` hanya menampilkan detik sehingga baris **Target Mulai** memperlihatkan teks identik di kedua sisi panah.  
  fix: Tampilkan milidetik ketika kedua waktu berbeda tetapi hasil format sampai detik masih sama. Uji satu perubahan dengan selisih kurang dari satu detik.

Coverage: Saya mencocokkan pasangan `start_mode`/`planned_start_at`, echo `start_at`, perbandingan waktu, dan `change_start` dari kontrak hingga dialog. Kunci riwayat API cocok dengan label web. Prefiks invalidasi S5 cocok dengan kueri kalender berparameter. SQL kandidat dan `calendarBar` memakai urutan sumber waktu yang sama untuk tiket terjadwal, tiket lama, dan pekerjaan yang sudah dimulai. Saya juga memeriksa ADR 0024, klaim implementasi modul, ledger rencana, dan disposisi review kedua track.

### Coverage (owasp.md)

- Idempotency: n/a untuk perubahan jadwal S5 dan aksi `start`. Keduanya memakai versi tiket. Replay pembuatan tiket dan aksi teks S6 tetap membaca detail terkini.
- Race conditions: not found pada penulisan jadwal. Pemeriksaan versi dan transisi berlangsung di bawah kunci transaksi. Riwayat mengikuti penulisan yang menang.
- N+1: not found. Kalender memilih kolom baru dalam kueri kandidat. Layanan usulan membaca hari libur sekali. Web merender riwayat dari satu halaman hasil.
- A01 Access control / API1 / API5 / API7: not found pada perubahan. `change_start` memerlukan izin penugasan serta tiket `new` yang sudah ditugaskan. Kalender mempertahankan izin baca. URL dari pengguna dan isolasi tenant n/a (S09).
- A02 Misconfiguration / API8: n/a. Diff tidak mengubah konfigurasi CORS, header, atau rute debug.
- A03 Supply chain: n/a. Diff tidak mengubah dependensi atau lockfile.
- A04 Cryptography: n/a. Diff tidak mengubah token, cookie, atau kunci.
- A05 Injection: not found. Perubahan SQL memakai kolom dan ekspresi tetap. React merender nilai riwayat sebagai teks.
- A06 Insecure design / API6: found pada batas waktu lintas kontrak di F2. Server tetap menentukan aktor, status, dan waktu untuk mode `now`.
- A07 Authentication / API2: n/a. Alur autentikasi dan kredensial tetap memakai mekanisme yang sudah ada.
- A08 Data integrity: found pada F2 untuk nilai tulis yang melampaui kontrak baca. Perubahan jadwal dan riwayat memakai transaksi yang sama.
- A09 Logging and alerting: not found pada perubahan log aktivitas. Controller membedakan perubahan prioritas, jadwal, dan keduanya. Diff tidak mengubah alerting.
- A10 Exceptional conditions: found pada respons waktu F2 dan penanganan usulan kosong F3.
- API3 Object properties: found pada validasi properti waktu F2. Pasangan mode dan waktu diperiksa server. DTO kalender tetap mengekspos tanggal bar tanpa jam persis.
- API4 Resource consumption: not found pada kueri yang berubah. Jendela hari libur dibatasi 400 hari dan batas kandidat kalender tetap berlaku.
- API9 Inventory: not found untuk perubahan rute. `assignment/api.md` mencatat perubahan request, respons, dan dampak pada tab lama. Dokumen juga mencatat kesenjangan Postman sejak S2.
- API10 Third-party APIs: n/a. Perubahan tidak menambah konsumsi API pihak ketiga.

Limitations: Review ini bersifat statis. Angka gate berasal dari bukti QA yang diberikan. Saya tidak menjalankan Git, tes, gate, atau browser. `team:whoami` melaporkan `origin/dev` tidak terjangkau, sehingga saya tidak dapat memverifikasi roster sesi.
## Dispositions (QA, owners named)

- F1 (medium) — accepted, owner FE: `52b595a` invalidates the calendar entries after every S6 work mutation.
- F2 (medium) — accepted, owner ARC (contract): `34a99ef` bounds `zDateTime` to 1970-01-01Z..9999-12-31T23:59:59.999Z after normalization.
- F3 (low) — accepted (cheap), owner FE: `7d788fe`.
- F4 (low) — accepted risk: the web sends whole minutes; a sub-second start change only comes from a crafted request and changes no rule.

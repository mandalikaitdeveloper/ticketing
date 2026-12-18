# DESIGN review r1 — ticket-target-start

- Reviewed commit: `9ccc3cc627a48a6bdc8a58c05fb7811769e7adbc`
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`
- Author: Claude Code (`claude-opus-5-5`), ARC Mikael; SA Kujangga

## Reply

Verdict: REVISE  
Summary: [Certain] Desain perlu direvisi sebelum implementasi. Aturan `change_start` dapat memblokir penugasan pertama, kontrak UI belum menerapkan pengecualian Q10, dan basis data belum menjamin urutan target untuk tiket `new`.

Findings:

- id: F1  
  severity: high  
  rule: BR25, AC77–AC79  
  path: docs/modules/ticket/assignment/flow.md:237  
  evidence: Dialog harus mengunci input dan menghilangkan start dari permintaan ketika `allowed_actions` tidak memuat `change_start`. Tiket yang belum ditugaskan selalu memenuhi kondisi itu karena `change_start` mensyaratkan assignee pada baris 191. Namun, `POST /assign` mewajibkan `start_mode`.  
  fix: Terapkan pemeriksaan `change_start` hanya pada dialog edit. Pada penugasan pertama, gunakan aksi `assign` untuk membuka input dan mengirim `start_mode`.

- id: F2  
  severity: medium  
  rule: BR26, Q10  
  path: docs/modules/ticket/assignment/flow.md:235  
  evidence: Aturan UI menandai finish sebelum start sebagai kesalahan tanpa syarat status. Contohnya, staf mulai pada 11 Januari untuk rencana 15 Januari. Pada 12 Januari, admin boleh memajukan finish ke 13 Januari menurut Q10. UI dapat menolak perubahan yang diterima API.  
  fix: Batasi validasi urutan kedua target di UI pada status `new`. Tambahkan contoh Q10 untuk form dan API, termasuk hasil setelah muat ulang.

- id: F3  
  severity: medium  
  rule: D13, T07  
  path: docs/modules/ticket/assignment/data.md:134  
  evidence: CHECK usulan hanya menjamin adanya assignee. Penulisan langsung dapat menyimpan tiket `new` dengan start 13.00 dan finish 12.00. Q10 memberi pengecualian setelah pekerjaan dimulai.  
  fix: Tambahkan CHECK `status <> 'new' OR planned_start_at IS NULL OR target_at > planned_start_at`. Pertahankan CHECK assignee. Verifikasi penolakan pada `new`, penerimaan data lama dengan start null, dan penerimaan kasus Q10.

- id: F4  
  severity: medium  
  rule: BR31, AC88–AC89  
  path: docs/modules/ticket/assignment/flow.md:233  
  evidence: Form membedakan finish manual dan otomatis. Saat dialog dibuka kembali, API hanya mengembalikan waktu tersimpan. Dua finish identik dapat berasal dari input manual atau usulan. Desain belum menentukan apakah perubahan prioritas boleh menimpa nilai tersebut.  
  fix: Tetapkan perlakuan terhadap finish tersimpan saat membuka dialog edit. Pilihan yang menjaga Q7 ialah melindungi nilai tersimpan sampai admin memilih usulan baru. Tambahkan contoh perubahan prioritas setelah dialog dibuka kembali.

- id: F5  
  severity: medium  
  rule: BR31, AC89  
  path: docs/modules/ticket/assignment/flow.md:227  
  evidence: Dalam mode `now`, form tidak mengirim anchor. Server mengembalikan waktu yang dipilihnya sendiri. Form tidak memiliki timestamp pembanding sehingga aturan kecocokan anchor dapat membuang usulan yang masih berlaku.  
  fix: Cocokkan respons dengan permintaan aktif melalui nomor urut, tiket, prioritas, dan mode. Bandingkan timestamp hanya untuk `scheduled`. Uji pergantian `now → scheduled → now` dengan respons yang datang terbalik.

- id: F6  
  severity: medium  
  rule: E04, BR28  
  path: docs/modules/ticket/assignment/flow.md:226  
  evidence: Alur baru memanggil `proposeTarget` langsung. Fungsi itu melempar error jika pencarian hari kerja mencapai batas. `ticket.service.ts:435–442` saat ini mencatat peringatan dan mengembalikan `suggested_at: null` untuk kondisi tersebut. Mengikuti alur baru secara harfiah mengubah hasil menjadi 500.  
  fix: Gunakan `proposeWithHolidays(anchor, hours, isWorkingDay)`. Pertahankan respons sukses dengan usulan null saat pencarian mencapai batas.

- id: F7  
  severity: medium  
  rule: H06  
  path: docs/modules/ticket/assignment/api.md:165  
  evidence: Dokumen menyebut perubahan respons aman karena kedua aplikasi dikirim dari cabang yang sama. Parser `.strict()` versi lama menolak field baru. Dampaknya juga mencapai respons create dan work melalui `ticket.schema.ts:259` dan `work/work.schema.ts:88`.  
  fix: Catat semua respons turunan dan konsumen yang memvalidasinya saat runtime. Gunakan hasil inventaris untuk menetapkan kompatibilitas. Jika parser lama sudah digunakan, sediakan bentuk respons yang kompatibel atau versi kontrak baru.

- id: F8  
  severity: low  
  rule: BR27, BR30  
  path: docs/architecture/0024-ticket-planned-start.md:13  
  evidence: ADR menyatakan tiket hanya meninggalkan `new` melalui T7. `ticket.utils.ts:57–65` juga mengizinkan pembatalan tiket tanpa assignee dan penolakan tiket dengan atau tanpa assignee. Tiket yang ditolak dapat meninggalkan `new` tanpa pernah mulai dikerjakan.  
  fix: Nyatakan kondisi yang digunakan validator secara langsung. Start dapat diedit selama tiket berstatus `new` dan memiliki assignee. Penolakan mengunci jadwal meskipun pekerjaan belum dimulai.

- id: F9  
  severity: low  
  rule: H02, AC78–AC80  
  path: docs/architecture/0024-ticket-planned-start.md:35  
  evidence: ADR menyebut null berarti tidak berubah dan menyebut dua input wajib pada baris 39. `assignment/api.md:140–152` menetapkan bahwa penghilangan field mempertahankan start saat edit. Mode `now` justru melarang `planned_start_at`.  
  fix: Selaraskan ADR dengan kontrak API. Bedakan field yang dihilangkan, null eksplisit, `now`, dan `scheduled`. Pada assign, hanya `start_mode` yang selalu wajib di antara kedua input baru.

- id: F10  
  severity: low  
  rule: BR33, AC90  
  path: docs/modules/ticket/assignment/README.md:559  
  evidence: AC90 mengharapkan pergeseran dua jam saat Pemohon menjawab. `reply.service.ts:310–326` hanya menggeser target jika statusnya `waiting_requester`. Durasi dihitung dari `waiting_since`. Dua jam setelah penugasan dapat menghasilkan pergeseran berbeda atau tidak menggeser finish.  
  fix: Tetapkan waktu masuk `waiting_requester` dan waktu jawaban pada contoh. Periksa bahwa finish bergeser dua jam dan `planned_start_at` tetap sama.

Coverage: [Certain] Pemeriksaan mencakup sembilan dokumen sasaran pada `9ccc3cc627a48a6bdc8a58c05fb7811769e7adbc`, BR25–BR35, AC77–AC92, AB19–AB21, dan Q1–Q10. Acuan mencakup `AGENTS.md`, konteks produk, katalog backend dan frontend, serta seluruh berkas sumber yang diminta. Pemeriksaan juga mencakup dialog penugasan, konsumen kontrak create/work, dan CHECK penugasan yang sudah ada.

- Idempotency: Tidak ditemukan celah baru. Pengulangan mutasi yang berhasil membawa versi lama.
- Race conditions: F3. Alur transaksi sudah mengunci tiket sebelum memeriksa versi. AC92 mencakup dua penulis dan satu riwayat pemenang.
- N+1: Tidak ditemukan pembacaan baru per baris. Kalender memakai satu kueri kandidat dan usulan memakai satu pembacaan libur terbatas.
- A01 Access control / API1 / API5 / API7: Gate penugasan, cakupan detail, dan pembatasan kalender tetap berlaku untuk AB19 dan AB21. Isolasi tenant tidak berlaku menurut S09. Desain tidak menerima URL tujuan.
- A02 Misconfiguration / API8: Tidak berlaku pada delta. Desain memakai rute dan konfigurasi HTTP yang ada.
- A03 Supply chain: Tidak berlaku. Desain tidak menambah dependensi.
- A04 Cryptography: Tidak berlaku. Desain tidak mengubah token, kunci, atau transport.
- A05 Injection: Tidak ditemukan masukan SQL mentah. Kalender memakai tagged SQL dan ekspresi kolom tetap.
- A06 Insecure design / API6: F3 pada invariant jadwal. AB19–AB21 mencakup mutasi tanpa izin, versi usang, dan pembatasan detail kalender.
- A07 Authentication / API2: Tidak berlaku pada delta. Rute memakai sesi yang sudah ada.
- A08 Data integrity: F3. Perubahan tiket dan riwayat berada dalam satu transaksi. Pergeseran setelah menunggu hanya menulis finish.
- A09 Logging and alerting: F6 mencakup peringatan pencarian hari kerja. Mutasi tetap memakai activity log yang ada. Desain tidak mengubah alerting.
- A10 Exceptional conditions: F6. Pemeriksaan juga mencakup urutan 409 versi/status, 422 per field, dan pemulihan saat usulan gagal.
- API3 Object properties: Pasangan input dibatasi oleh mode. Server menentukan `now`. Kalender mengembalikan tanggal tanpa menambah jam persis pada respons.
- API4 Resource consumption: Jendela libur dibatasi 400 hari. Batas kandidat kalender tetap berlaku.
- API9 Inventory: F7. Rute yang berubah memiliki konsumen, tetapi inventaris respons turunan belum lengkap.
- API10 Third-party APIs: Tidak berlaku. Alur ini tidak menambah panggilan keluar.

Limitations: Pemeriksaan terbatas pada desain dan sumber di commit tersebut. Tes, migrasi, gate, dan browser tidak dijalankan. `team:whoami` tidak dapat memverifikasi roster karena `origin/dev` tidak terjangkau. Tidak ada berkas yang diubah.
## Dispositions (ARC)

- F1 (high) — accepted. `change_start` needs an assignee, so an unassigned ticket never lists it. Fix: assignment flow.md → Web flow, row "Start inputs": the `assign` action covers the assign dialog; only edit dialogs read `change_start`. Plan N4, T14.
- F2 (medium) — accepted. Fix: Web flow row "Invalid finish" runs the order check only while the ticket is `new`. Plan T14 tests the Q10 case.
- F3 (medium) — accepted. Fix: second CHECK `tickets_planned_start_order` (`status <> 'new' OR planned_start_at IS NULL OR target_at > planned_start_at`) in data.md and ADR 0024 decision 1. The wait shift writes `target_at` only on `waiting_requester` (`reply.service.ts:310–326`), so it never meets the CHECK. Plan T7 migration test.
- F4 (medium) — accepted. Fix: an edit dialog opens with the stored finish as `manual`; a proposal shows as helper text with "Gunakan usulan" (flow.md → Web flow). BR31 is unchanged: this classifies a stored finish as manual. The button is new UI; the start bundle names it for the user.
- F5 (medium) — accepted. Fix: keep the existing sequence counter (`assignment-dialog.tsx:75–81`); compare the echo only for `scheduled`. Plan T14 tests `now → scheduled → now` in reverse order.
- F6 (medium) — accepted. Fix: flow.md → Target proposal step 4 uses `proposeWithHolidays` and keeps the 200 with `suggested_at: null` on a guard stop.
- F7 (medium) — accepted in part. The inventory is added to api.md (create and work result extend `ResponseTicketSchema`; the queue item). Rejected: a second contract version. Evidence: the web casts answers without a runtime parse (no `.parse`/`safeParse` of an answer in `apps/web/src/features/ticket/`), and `deploy.sh:67–70` migrates, builds, and reloads both apps in one run.
- F8 (low) — accepted. ADR 0024 context and decision 3 name the reject path.
- F9 (low) — accepted. ADR 0024 decision 2 separates absent, `now`, and `scheduled`; no explicit null.
- F10 (low) — accepted. Plan N6 fixes the AC90 fixture (`waiting_since` 10:00, answer 12:00). The README AC text stays (SA scope).

Candidate lessons: none new; F1 is a case of "derive dialog gating from the action that opens it".

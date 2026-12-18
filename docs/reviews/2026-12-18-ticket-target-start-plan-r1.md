# PLAN review r1 — ticket-target-start

- Reviewed commit: `b42b47b62699360e01e46f8eb5f05e5e40501c1d`
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`

## Reply

Verdict: REVISE  
Summary: [Certain] T4 membatasi izin tulis ARC sehingga satu fixture yang akan gagal berada di luar cakupan kontrak. T7 dan T10 juga mensyaratkan typecheck hijau sebelum cabang yang diperiksa menerima seluruh perbaikannya.

Findings:

- id: F1  
  severity: high  
  rule: L121  
  path: docs/plans/2026-12-18-ticket-target-start.md:39  
  evidence: `ResponseTicketWorkResultSchema` memperluas skema detail. Fixture di `packages/shared/src/ticket/work/work.schema.test.ts:147` tidak memiliki `planned_start_at`. Baris 181 mem-parsing fixture tersebut sebagai hasil yang valid. Gate shared T4 menjalankan tes ini, tetapi ownership baris 72 hanya mengizinkan dua file shared lainnya.  
  fix: Tambahkan `work.schema.test.ts` ke T4 dan ownership ARC. Perbarui fixture hasil kerja, lalu verifikasi bahwa kontrak item worklist tetap sama.

- id: F2  
  severity: high  
  rule: L115, L121  
  path: docs/plans/2026-12-18-ticket-target-start.md:42  
  evidence: T7 mensyaratkan typecheck API hijau. Kedua return `suggestTarget` di `ticket.service.ts:422–424` belum menyertakan `start_at` yang diwajibkan kontrak. T8 baru mengerjakan fungsi tersebut setelah T7. Pada FE, mock di `assignment-dialog.test.tsx:97` dan `gaps/assignment-gaps.test.tsx:93` juga belum memiliki `start_at`. T13 mensyaratkan typecheck hijau, tetapi N3 tidak menyebut kedua mock tersebut.  
  fix: Jadwalkan implementasi dan tes respons proposal sebelum typecheck hijau pertama BE. Daftarkan kedua mock secara eksplisit pada T13. Perbarui N3 dengan nama file dan perubahan tipe yang diperlukan.

- id: F3  
  severity: high  
  rule: L121  
  path: docs/plans/2026-12-18-ticket-target-start.md:63  
  evidence: N3 memakai error TypeScript untuk menemukan pemanggil yang rusak. `apps/api/src/test/ticket/notification/notification.assignment.route.test.ts:37` mengirim JSON penugasan tanpa `start_mode`. Request sukses lama akan mendapat 422 sebelum notifikasi dibuat. Typecheck tidak mendeteksi payload HTTP ini.  
  fix: Inventarisasi pemanggil `POST /assign` dan pemanggil service langsung. Beri setiap fixture pemilik dan perintah tes. Pertahankan payload lama hanya untuk kasus yang memang mengharapkan 422.

- id: F4  
  severity: high  
  rule: L161  
  path: docs/plans/2026-12-18-ticket-target-start.md:45  
  evidence: T10 mengubah tes API tetapi menjalankan typecheck web. Worktree BE berangkat dari T6 dan tidak menerima perbaikan FE di T13. T10 dapat gagal karena error FE yang sudah diketahui, sementara kesalahan tipe dalam tes API lolos dari pemeriksaan ini.  
  fix: Jalankan `bun run --cwd apps/api typecheck` pada T10. Jika `route-keys.route.test.ts` diubah, masukkan juga file tersebut ke perintah tes T10.

- id: F5  
  severity: medium  
  rule: H01  
  path: docs/plans/2026-12-18-ticket-target-start.md:62  
  evidence: `QueryTicketTargetSuggestionDTO` saat ini menggunakan `z.infer` di `packages/shared/src/ticket/ticket.schema.ts:194`. `zDateTime` menerima string ber-offset dan menghasilkan `Date`. FE memberikan DTO itu langsung ke `searchParams`. N2 hanya memeriksa query opsional. N4 juga belum menetapkan cara membandingkan `13:00+07:00` dengan echo `06:00Z` yang mewakili waktu sama.  
  fix: Tetapkan tipe input wire dan tipe hasil validasi API secara eksplisit. Uji timestamp ber-offset pada request, echo UTC pada response, dan kesamaan instan di dialog.

- id: F6  
  severity: medium  
  rule: L007  
  path: docs/plans/2026-12-18-ticket-target-start.md:49  
  evidence: T14 menyatakan converter hanya mengirim start saat berubah. Pada assign baru, pengguna dapat mempertahankan pilihan awal “Mulai sekarang”. Request itu tetap wajib menyertakan `start_mode: "now"`. Pada edit legacy, start kosong justru harus tetap absen untuk perubahan staf saja.  
  fix: Tambahkan assertion payload terpisah untuk assign default, assign terjadwal, dan edit legacy tanpa perubahan start. Jalankan melalui submit dialog.

- id: F7  
  severity: medium  
  rule: L007, L184  
  path: docs/plans/2026-12-18-ticket-target-start.md:49  
  evidence: T14 menempatkan respons terbalik, kegagalan proposal, dan perlindungan nilai manual pada tes schema/converter. Urutan request dan pembaruan field dimiliki `assignment-dialog.tsx:56` dan fungsi `propose`. Tes schema dapat lulus meski respons lama menimpa input pengguna.  
  fix: Gunakan promise yang dapat diselesaikan terpisah dalam `assignment-dialog.test.tsx`. Uji respons terbalik, kegagalan lalu submit manual, serta “Gunakan usulan” yang mengaktifkan mode otomatis kembali.

- id: F8  
  severity: medium  
  rule: L007  
  path: docs/plans/2026-12-18-ticket-target-start.md:66  
  evidence: Pemetaan AC tidak selalu memverifikasi lapisan yang disetujui. T10 tidak mencantumkan keberhasilan assign untuk empat tipe pada AC77, batas finish pada AC81, atau penolakan atomik dan respons 409 pada AC87. T15 hanya menguji label untuk AC86. Renderer `ticket-history.tsx:37` memiliki logika format tanggal tersendiri.  
  fix: Tambahkan kasus route tersebut. Render riwayat perubahan start dan periksa nilai lama serta baru dalam WIB. Untuk AC85, baca kembali detail setelah staf benar-benar memulai pekerjaan lebih awal.

- id: F9  
  severity: medium  
  rule: L007, L184  
  path: docs/plans/2026-12-18-ticket-target-start.md:42  
  evidence: AC90 mengharuskan balasan Pemohon memindahkan finish selama dua jam sambil mempertahankan start. Perintah T7 tidak menjalankan suite balasan. Kasus yang sudah menjalankan transisi tersebut ada di `apps/api/src/test/ticket/reply/reply.post.service.test.ts:709`.  
  fix: Tambahkan suite balasan ke daftar file dan verifikasi T7. Periksa `target_at`, `planned_start_at`, dan waktu respons pertama setelah transaksi balasan.

- id: F10  
  severity: medium  
  rule: S05, L007  
  path: docs/plans/2026-12-18-ticket-target-start.md:66  
  evidence: N6 memperlakukan bentuk respons yang tetap sama sebagai bukti AB21. Nilai `can_open` dan isi `detail` dapat membocorkan akses tanpa mengubah bentuk JSON. T9 juga tidak memeriksa tampilan tautan pada bar terjadwal.  
  fix: Jalankan query sebagai pemirsa kalender dengan hak terbatas. Periksa `can_open`, field detail sesuai cakupan, dan ketiadaan tautan “Buka Tiket”. Kaitkan pemeriksaan UI dengan `calendar-dialogs.test.tsx:81`.

- id: F11  
  severity: medium  
  rule: L007  
  path: docs/plans/2026-12-18-ticket-target-start.md:43  
  evidence: T8 memeriksa tanggal masa depan dan proyek. Kontrak juga menerima `start_at` di masa lalu untuk start tersimpan. BR30 membedakan start lampau yang dipertahankan dari perubahan ke waktu lampau. T7–T8 tidak menetapkan assertion untuk perbedaan tersebut atau untuk tiket yang dibuka kembali.  
  fix: Uji proposal dengan anchor lampau, edit `new` dengan instan tersimpan yang sama, dan penolakan start baru setelah reopen. Periksa bahwa edit yang ditolak tidak mengubah staf, versi, atau riwayat.

- id: F12  
  severity: medium  
  rule: -  
  path: docs/plans/2026-12-18-ticket-target-start.md:73  
  evidence: T11 dan T16 mewajibkan file bukti keamanan di `docs/reviews/`. Kolom `May write` BE dan FE hanya mengizinkan path aplikasi. Masing-masing pelaksana tidak dapat memenuhi kedua instruksi sekaligus.  
  fix: Berikan masing-masing track izin tulis atas file bukti keamanan miliknya. Tetapkan penulis dan waktu pencatatan ledger untuk setiap hand-off.

- id: F13  
  severity: medium  
  rule: -  
  path: docs/plans/2026-12-18-ticket-target-start.md:41  
  evidence: T6 tidak mencatat status `contract-locked` dan posisi berikutnya pada PRD. T12/T17 menempatkan hasil merge pada hand-off BE/FE, sementara T6 meminta ARC berhenti. `docs/team.md` menugaskan ARC untuk merge, mencatat hand-off, dan mengubah status menjadi `built` saat track terakhir masuk.  
  fix: Nyatakan kapan ARC melanjutkan pekerjaan. Tetapkan pembaruan PRD pada T6, merge dan ledger oleh ARC pada setiap hand-off, lalu `built` pada merge terakhir.

- id: F14  
  severity: medium  
  rule: -  
  path: docs/plans/2026-12-18-ticket-target-start.md:30  
  evidence: Plan menempatkan full gate di `branch-finish`, yang baru dipanggil setelah sign-off pada T23. `docs/team.md` mensyaratkan QA menjalankan gate setelah commit records dan sebelum CODE branch review serta laporan QA.  
  fix: Tempatkan gate integrasi QA setelah T19 dan sebelum CODE branch review. Gunakan kembali hasil itu saat `branch-finish` jika perubahan berikutnya memenuhi syarat penggunaan ulang.

- id: F15  
  severity: medium  
  rule: L034  
  path: docs/plans/2026-12-18-ticket-target-start.md:53  
  evidence: Kontrak API menyatakan tab lama mengirim assign tanpa `start_mode` dan mendapat 422 setelah deploy. Dokumen mewajibkan release note yang meminta pengguna memuat ulang tab. T18 hanya mencakup status, ADR, PRD, dan Postman.  
  fix: Tetapkan pemilik catatan rilis dan verifikasi bahwa catatan tersebut memuat instruksi reload sebelum penugasan berikutnya.

Coverage: Seluruh plan pada commit `b42b47b62699360e01e46f8eb5f05e5e40501c1d`, bagian desain yang ditentukan, dan ADR 0024. Pemeriksaan mencakup BR25–BR35, AC77–AC92, AB19–AB21, Q10, urutan kontrak, ownership, hand-off, serta kolom skill dan verifikasi. Saya mencocokkan service, form, dialog, mapper, fixture, daftar tes, konfigurasi Vitest, dan script paket dengan tugas yang merujuknya.

Limitations: Review bersifat statis. Sesuai permintaan, saya tidak menjalankan tes atau gate dan tidak mengubah file. `team:whoami` tidak dapat membaca `origin/dev`, sehingga posisi sesi tidak terverifikasi dari remote.
## Dispositions (ARC)

All 15 accepted. The task table is renumbered (T1–T25).

- F1 — `work.schema.test.ts` is in T4 and in the contract ownership row (fixture only).
- F2 — new T7 is a caller-fix task: mappers, `suggestTarget` echo, parsed types, and every N3 test file, before any behavior. N3 lists the two web suggestion mocks; T14 fixes them.
- F3 — N3 lists the HTTP callers of `/assign` (grep), and T7 sends `start_mode: "now"` in them, except a case that expects 422.
- F4 — T11 runs the API type check, not the web one. `route-keys.route.test.ts` is no longer in T11.
- F5 — N2 fixes the types (`z.input` for the web, `z.infer` for the API). T9 tests the UTC echo of an offset input. N4 compares instants with `getTime()`.
- F6 — N10 asserts the submit payload for default assign, scheduled assign, and a legacy staff-only reassign.
- F7 — N10 moves the order, failure, and manual-finish cases to the dialog test with deferred promises.
- F8 — N9 adds AC77 for four types, AC81 at the route, and AC87 atomic 409. T16 renders the history start change in WIB and the `in_progress` detail (AC85).
- F9 — T8 runs `reply/reply.post.service.test.ts` for AC90 (N7).
- F10 — T10 tests `can_open: false` and `detail: null` for a Requester on another person's scheduled ticket. T22 cites `calendar-dialogs.test.tsx`.
- F11 — N7 adds the BR30 cases (unchanged past start, new past start, start after reopen). T9 tests a past anchor.
- F12 — the be and fe ownership rows include their security evidence file. Only the orchestrator writes the ledger.
- F13 — T6 sets the PRD row `contract-locked`. T13 and T18: ARC merges each track, writes the `hand-off <track>` row, and sets `built` after the last.
- F14 — new T21: QA runs the full gate baseline after the records commit and before the CODE branch review.
- F15 — T19 writes `## Release note` in the plan with the reload instruction; `branch-finish` copies it into the PR body.

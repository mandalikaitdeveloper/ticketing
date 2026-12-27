# CODE branch review r2: ticket-kanban

Reviewed commit: `5492bedc` · Delta: `8059ef45..5492bedc` (475 lines) · Stage: CODE whole branch, round 2 (QA T21), 2026-12-28
Reviewer: Codex CLI 0.179.0, `gpt-6.2-sol`, effort medium, `codex exec -s read-only -c approval_policy=never`, `CODEX_HOME=/Users/mandalika/.codex`. Builder of the delta: Claude Opus (QA Mikael, acting as FE and BE holder).

Verdict: REVISE. 2 medium, 4 low. The reviewer accepted the S1-F3 disposition and the a11y part of S2-F4.

## Dispositions

- F1 (medium): accepted, fixed in `61a26c0c`. The TX guard accepts only `TX_OPTIONS` or `{ ...TX_OPTIONS, isolationLevel }`; a probe test shows that a `timeout` or `maxWait` override fails.
- F2 (medium): accepted, fixed in `f70a88fe`. A refused write cancels a running GET before it sets `can_edit` false. Test: "drops a GET that started before a refused write…" (fails without the fix).
- F3 (low): accepted, fixed in `f70a88fe`. The cache stores the refused code; an open dialog shows "Anda tidak bisa mengubah papan ini." after `BOARD_EDIT_FORBIDDEN`.
- F4 (low): accepted, fixed in `f70a88fe`. The refusal keeps `readFailed`. Test: "keeps the fact of a failed GET…" (fails without the fix).
- F5 (low): accepted, fixed in `b59182a6` (`ui.md`).
- F6 (low): accepted, fixed in `b59182a6` (`ui.md`: "Dibuat", "Diperbarui", "Menyimpan...").

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: **[Certain]** Guard G1 menerima opsi yang menimpa batas transaksi. Kontrol edit masih bisa aktif kembali dari GET lama ketika antrean mutasi berjalan. G2 sudah diperbaiki dengan payload yang lolos skema dan pemeriksaan bahwa jumlah papan tetap sama.

Findings:

- id: F1
  severity: medium
  rule: D03, Testing Policy § Existing tests and gates
  path: `apps/api/src/test/conventions/ticket-transaction-options.test.ts:20`
  evidence: Guard menerima objek apa pun yang memuat `...TX_OPTIONS`. Contohnya, `{ ...TX_OPTIONS, timeout: 120_000 }` lolos meski menimpa batas 30 detik dari `ticket.service.ts:32`. Bentuk aktual di `board.service.ts:108` hanya menambahkan `isolationLevel`.
  fix: Terima `TX_OPTIONS` langsung atau bentuk objek yang hanya menambahkan `isolationLevel`. Tambahkan kasus yang memastikan penggantian `maxWait` atau `timeout` ditolak.

- id: F2
  severity: medium
  rule: BR5, BR6, BR22, FQ01
  path: `apps/web/src/features/ticket/board/use.board.ts:81`
  evidence: Dua write masuk antrean, lalu GET mengambil snapshot saat papan masih bisa diedit. Write pertama menerima `BOARD_READ_ONLY` dan mengunci kontrol. Dengan write kedua masih tertunda, baris 91 menunda refetch. GET lama dapat mengembalikan `can_edit: true`. Jika write kedua dan GET terakhir gagal dengan 500, kontrol tetap aktif. Tes di `use.board.test.tsx:172` hanya mencakup satu write.
  fix: Batalkan GET yang masih berjalan saat penolakan edit diterima. Uji dua write, GET lama yang selesai terlambat, dan refetch terakhir yang gagal.

- id: F3
  severity: low
  rule: DS-M01, DS-W03
  path: `apps/web/src/features/ticket/board/use.board.ts:85`
  evidence: `BOARD_EDIT_FORBIDDEN` pada tiket aktif kini mengunci dialog yang masih terbuka. Toast menyatakan pengguna tidak bisa mengubah papan, tetapi `column-dialog.tsx:63` dan `card-dialog.tsx:82` menampilkan “Tiket tidak aktif lagi.”
  fix: Teruskan alasan penguncian ke dialog. Gunakan pesan izin untuk `BOARD_EDIT_FORBIDDEN` dan pesan status untuk `BOARD_READ_ONLY`.

- id: F4
  severity: low
  rule: BR19, FQ01
  path: `apps/web/src/features/ticket/board/use.board.ts:85`
  evidence: Jika GET terbaru gagal saat write masih berjalan, `setQueryData` pada penolakan edit menghapus status error GET. Jalur sukses di baris 74–77 menjaga status itu lewat `readFailed`, sementara jalur baru tidak. Peringatan kartu terbuka di `resolve-dialog.tsx:19` dapat muncul lagi dari data lama selama refetch berikutnya masih berjalan.
  fix: Pertahankan status kegagalan GET pada pembaruan cache ini. Uji GET 200, GET 500, lalu penolakan edit saat refetch berikutnya tertunda.

- id: F5
  severity: low
  rule: BR3
  path: `docs/modules/ticket/board/ui.md:208`
  evidence: Baris baru menyatakan tab selalu tersembunyi setelah refetch menyusul `TICKET_NOT_FOUND`. Jika refetch gagal dengan 500, `board.queries.ts:18–19` meneruskan error dan `ticket-detail-page.tsx:85` masih memakai data dari GET sebelumnya.
  fix: Sebutkan bahwa tab tersembunyi ketika refetch mengembalikan 403 atau 404. Dokumentasikan tampilan yang tersisa jika refetch gagal.

- id: F6
  severity: low
  rule: "-"
  path: `docs/modules/ticket/board/ui.md:138`
  evidence: Disposisi S2-F4 cukup untuk label aksesibilitas yang tersimpan di kode. Namun, bagian yang sama masih melewatkan teks tampak “Dibuat” dan “Diperbarui” di `card-dialog.tsx:37–40`, serta status tunggu “Menyimpan...” di baris 127.
  fix: Catat label metadata pada baris *Meta line* dan tambahkan status tunggu pada baris tindakan dialog.

Coverage: Saya memeriksa delta `8059ef45..5492bedc`, catatan putaran pertama, dan ledger T21. Cakupan meliputi `use.board.ts`, `board.errors.ts`, `use.board.test.tsx`, `route-keys.scope.route.test.ts`, `ticket-transaction-options.test.ts`, `ui.md`, `flow.md`, dan 11 request di folder Postman “Ticket board (IT)”. Saya mencocokkan perubahan dengan rute, controller, service, scope, skema bersama, kueri, dialog, katalog aturan backend dan frontend, serta Testing Policy.

- S1-F1 membaik untuk satu mutasi. F2–F4 mencatat kasus yang masih terbuka. S1-F2 sudah memetakan kedua kode 404. F5 mencatat batas perilaku tab yang didokumentasikan.
- S2-F1, S2-F2, S2-F3, S2-F5, dan S2-F6 cocok dengan implementasi yang diperiksa. S2-F4 diperbaiki sebagian. Saya menerima keputusan untuk menyimpan label aksesibilitas di kode dan mencatat teks tampak yang masih terlewat pada F6.
- Saya menerima disposisi S1-F3. Tipe waktu JSON dan DTO memang berbeda, tetapi `ParseDate` menerima kedua bentuk. FT02 dan FD02 tidak mewajibkan parsing respons sukses.
- G2 mempertahankan asersi penolakan dan keadaan data. Tidak ada tes yang dilewati atau dihapus dalam delta. G1 melemahkan guard sebagaimana dijelaskan pada F1.

### Coverage (owasp.md)

- Idempotency: n/a. Mutasi papan berupa catatan kerja dan berada di luar cakupan S11.
- Race conditions: found. F2 mencakup urutan respons GET dan antrean mutasi di UI.
- N+1: not found. Hook memakai kueri papan yang sama, dan service membaca kolom serta kartu per papan.
- A01 Access control / API1 / API5 / API7: not found pada delta. Saya mencocokkan urutan pemeriksaan hak baca dan edit dengan `board.route.ts` dan `lockBoard`. Tidak ada URL tujuan baru. Isolasi tenant n/a menurut S09.
- A02 Misconfiguration / API8: n/a. Delta tidak mengubah konfigurasi, CORS, header, atau registrasi rute.
- A03 Supply chain: n/a. Delta tidak mengubah dependensi atau lockfile.
- A04 Cryptography: n/a. Delta tidak mengubah token, cookie, secret, atau konfigurasi TLS.
- A05 Injection: not found pada delta. Pesan baru berupa teks tetap, dan SQL reorder yang dirujuk memakai tagged template.
- A06 Insecure design / API6: not found pada delta. Status tiket dan keputusan edit tetap berasal dari server.
- A07 Authentication / API2: n/a. Delta tidak mengubah autentikasi atau siklus sesi.
- A08 Data integrity: not found pada penulisan produksi. Delta tidak mengubah transaksi server. F1 mencatat pelemahan guard tes.
- A09 Logging and alerting: n/a. Delta tidak mengubah jalur log atau alerting.
- A10 Exceptional conditions: found. F2–F5 mencakup pemulihan UI, pesan penolakan, dan dokumentasi refetch.
- API3 Object properties: not found pada delta. Payload tes cocok dengan skema ketat, termasuk field nullable pada pembaruan kartu.
- API4 Resource consumption: found pada guard tes. F1 menunjukkan batas transaksi dapat ditimpa tanpa membuat guard gagal. Batas produksi tetap sama.
- API9 Inventory: not found. Sebelas metode dan path Postman cocok dengan rute papan.
- API10 Third-party APIs: n/a. Delta tidak menambah panggilan ke layanan pihak ketiga.

Limitations: Pemeriksaan ini statis dan hanya baca. Saya tidak menjalankan tes, gate, browser, atau audit operasional. Kedua catatan keamanan berstatus PASS. `team:whoami` tidak dapat mengonfirmasi roster karena `origin/dev` tidak terjangkau.

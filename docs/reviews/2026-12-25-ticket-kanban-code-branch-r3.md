# CODE branch review r3: ticket-kanban

Reviewed commit: `b59182a6` · Delta: `5492bedc..b59182a6` (406 lines) · Stage: CODE whole branch, round 3 (the cap; QA T21), 2026-12-28
Reviewer: Codex CLI 0.179.0, `gpt-6.2-sol`, effort medium, `codex exec -s read-only -c approval_policy=never`, `CODEX_HOME=/Users/mandalika/.codex`.

Verdict: APPROVED. 3 low.

## Dispositions

- F1 (low): accepted as a risk (QA report Q4). A GET answer does not carry the reason of `can_edit` false, so after a GET the dialog falls back to the ticket-state text. A reason field in the answer is a contract change.
- F2 (low): accepted, fixed in the QA records commit (`ui.md`: a failed refetch keeps the last board and its controls with "Papan gagal dimuat." and "Coba lagi").
- F3 (low): accepted, fixed in the QA records commit (`ui.md`: a card dialog whose own save gets the 409 closes and toasts).

## Reviewer reply (verbatim)

Verdict: APPROVED  
Summary: **[Certain]** Delta `5492bedc..b59182a6` memperbaiki F1, F2, F4, dan F6 dari ronde 2. F3 dan F5 masih menyisakan temuan rendah. Tidak ada temuan tinggi atau sedang yang terbuka.

Findings:

- id: F1
  severity: low
  rule: DS-W03, BR5
  path: `apps/web/src/features/ticket/board/board.queries.ts:17`
  evidence: F3 ronde 2 baru diperbaiki sampai GET berikutnya. Setelah PIC dipindah, pemegang `read-all` dan `work` tetap bisa membaca tiket aktif, tetapi penulisan mendapat `BOARD_EDIT_FORBIDDEN`. GET berikutnya mengembalikan `can_edit: false` dan menghapus `editRefused`. Dialog yang masih terbuka kembali menampilkan “Tiket tidak aktif lagi.”
  fix: Pertahankan alasan penolakan selama GET masih mengembalikan `can_edit: false`, atau tampilkan pesan netral saat alasan terkini tidak tersedia. Uji urutan 403 lalu GET 200 dengan `can_edit: false`.

- id: F2
  severity: low
  rule: BR3
  path: `docs/modules/ticket/board/ui.md:208`
  evidence: F5 ronde 2 sudah benar untuk GET 403 atau 404. Kalimat baru menyebut kontrol edit mati setelah `TICKET_NOT_FOUND` disusul GET 500. `use.board.ts:85–91` hanya mengunci cache untuk `BOARD_READ_ONLY` dan `BOARD_EDIT_FORBIDDEN`. Jika GET terakhir menyimpan `can_edit: true`, kegagalan refetch membuat kontrol edit tetap tampil.
  fix: Dokumentasikan bahwa papan dan kontrol terakhir tetap tampil bersama pesan gagal muat dan tombol “Coba lagi”.

- id: F3
  severity: low
  rule: DS-M01
  path: `docs/modules/ticket/board/ui.md:210`
  evidence: Baris baru menyatakan dialog terbuka mempertahankan draf setelah `BOARD_READ_ONLY`. Jika penyimpanan dari dialog kartu itu sendiri mendapat 409, `card-dialog.tsx:98–100` menutup dialog.
  fix: Bedakan dialog yang terkunci akibat mutasi lain dari dialog kartu yang ditutup setelah penyimpanannya sendiri mendapat 409.

Coverage: Saya membaca AGENTS.md, catatan ronde 1 dan 2, ledger T21, kedua katalog aturan, Testing Policy, dan bagian DESIGN terkait. Saya memeriksa seluruh delta, termasuk hook, kueri, pemetaan pesan, tab, tiga dialog, tes frontend, guard transaksi, dan `ui.md`. Saya juga memeriksa `route-keys.scope.route.test.ts`, bagian terkait di `flow.md`, serta 11 request Postman “Ticket board (IT)” terhadap rute, controller, service, scope, dan skema bersama.

- F1 ronde 2: Guard menolak penimpaan `timeout` dan `maxWait`. Tes baru mencakup keduanya.
- F2 ronde 2: Penolakan edit membatalkan GET yang tertunda. Tes mencakup dua mutasi dan kegagalan refetch terakhir.
- F4 ronde 2: Pembaruan cache mempertahankan `readFailed`, sehingga dialog resolve tetap menyembunyikan hitungan dari GET yang gagal.
- F6 ronde 2: Label “Dibuat”, “Diperbarui”, dan “Menyimpan...” cocok dengan dialog kartu.
- Delta tidak menghapus, melewati, atau melemahkan tes maupun gate. Tes scope tetap memeriksa penolakan dan keadaan data.

### Coverage (owasp.md)

- Idempotency: n/a. Mutasi papan berada di luar cakupan S11.
- Race conditions: not found. Saya memeriksa pembatalan GET sebelum cache dikunci dan skenario dua mutasi dalam antrean.
- N+1: not found. Hook memakai satu kueri papan. Service mengambil kolom dan kartu per papan.
- A01 Access control / API1 / API5 / API7: not found. Saya mencocokkan guard rute, urutan scope baca dan edit, dan penanganan penolakan. Delta tidak menambah URL tujuan. Isolasi tenant n/a menurut S09.
- A02 Misconfiguration / API8: n/a. Delta tidak mengubah konfigurasi server, CORS, atau header.
- A03 Supply chain: n/a. Delta tidak mengubah dependensi atau lockfile.
- A04 Cryptography: n/a. Delta tidak mengubah token, cookie, secret, atau TLS.
- A05 Injection: not found. Pesan baru berupa teks tetap. SQL pengurutan yang dirujuk memakai tagged template.
- A06 Insecure design / API6: not found. Service tetap menentukan status dan hak edit. Delta tidak menambah alur mutasi.
- A07 Authentication / API2: n/a. Delta tidak mengubah autentikasi atau siklus sesi.
- A08 Data integrity: not found. Penulisan server tetap sama, dan guard kini memeriksa penimpaan batas transaksi.
- A09 Logging and alerting: n/a. Delta tidak mengubah logging atau alerting.
- A10 Exceptional conditions: found. Temuan F1–F3 mencakup pesan dan dokumentasi pemulihan setelah penolakan.
- API3 Object properties: not found. Metadata cache bersifat lokal. Body Postman dan tes scope yang diperiksa sesuai dengan skema bersama.
- API4 Resource consumption: not found. Guard mempertahankan batas transaksi. Delta tidak menambah permintaan per baris.
- API9 Inventory: not found. Sebelas metode dan jalur Postman cocok dengan rute papan.
- API10 Third-party APIs: n/a. Delta tidak menambah integrasi pihak ketiga.

Limitations: Review ini statis dan hanya baca. Saya tidak mengubah berkas atau menjalankan tes, gate, browser, maupun audit operasional. Kedua catatan keamanan tercatat `PASS`. `team:whoami` tidak dapat mengonfirmasi roster karena `origin/dev` tidak terjangkau.

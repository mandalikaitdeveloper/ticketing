# CODE branch review r1: ticket-kanban

Reviewed commit: `8059ef45` · Base: `882d610f` · Stage: CODE whole branch, round 1 (QA T21), run on 2026-12-28
Reviewer: Codex CLI 0.179.0, `gpt-6.2-sol`, effort medium, `codex exec -s read-only -c approval_policy=never`, `CODEX_HOME=/Users/mandalika/.codex`, two slices in parallel. Builders: Claude Sonnet (contract, be, fe executors), Claude Opus (ARC records).
Slices: S1 seam (`git diff 882d610f..8059ef45 -- packages/shared apps/api/src/modules apps/api/prisma apps/web/src/features apps/web/src/app`, 3314 lines); S2 records and screens (`-- docs/modules docs/prd docs/product-context.md apps/api/docs apps/web/src/features/ticket/board/components`, 2637 lines).

Verdict: BLOCKED in both slices. Each reviewer read the OWASP rows as an operational audit that a static review cannot sign. 2 medium, 7 low. The QA full gate of the same commit found 2 more test failures (G1, G2 below).

## Dispositions

- S1-F1 (medium): accepted, fixed in `fc239482`. A 409 `BOARD_READ_ONLY` or 403 `BOARD_EDIT_FORBIDDEN` sets `can_edit` false in the cache until a GET answers. Test: `use.board.test.tsx` "turns editing off after …" (fails without the fix).
- S1-F2 (low): accepted, fixed in `fc239482`. `BOARD_NOT_FOUND` and `TICKET_NOT_FOUND` get their own toast text; the card-or-column text stays for the other 404 codes. `ui.md` States lists both texts (`fe706b4e`).
- S1-F3 (low): no change. Every feature service of the web app types the answer with the shared DTO and does not parse it (`ticket.service.ts:15`); the board view reads dates through `ParseDate`. A change is a repo-wide decision, not a board fix.
- S2-F1 (medium): accepted, fixed in `fe706b4e` (docs). The field error covers only a column that the board on screen no longer holds; a server 404 closes the dialog, shows the 404 toast, and reloads, as the States row says. The ARC sentence of `8059ef45` claimed more than the code does.
- S2-F2 (low): accepted, fixed in `fe706b4e`. The `BOARD_READ_ONLY` States row names the column dialog exception.
- S2-F3 (low): accepted, fixed in `fe706b4e`. `ui.md` names `readAt` as the visit check.
- S2-F4 (low): partly accepted, fixed in `fe706b4e`. `ui.md` now names the visible texts "Tanpa pelaksana", "<name> (PIC)", and "Detail kartu". The accessible names and tooltips stay in the code (DS-A02); `ui.md` does not list every `aria-label`.
- S2-F5 (low): accepted, fixed in `fe706b4e`. The Postman folder states the read right, the edit right, and the ticket state; "Update card" states that `null` clears a field and the stored assignee may stay.
- S2-F6 (low): accepted, fixed in `fe706b4e`. `flow.md` names `statement_timestamp()` for the reorder writes.
- G1 (gate, `bun run --cwd apps/api test`): `ticket-transaction-options.test.ts` refused `board.service.ts:102` (`{ ...TX_OPTIONS, isolationLevel }`). Fixed in `32206381`: the check also accepts an options object that spreads `TX_OPTIONS`. The bounds stay required.
- G2 (gate): `route-keys.scope.route.test.ts` sent `{ version: 3 }` to `POST /:number/board`, so the strict schema answered 422 before the scope. Fixed in `32206381`: each board write gets a valid strict body, the `:column_id` and `:card_id` params get a UUID, and the state check counts boards. The be track ran only the board and route-key tests, so it did not see G1 and G2.

## Reviewer reply S1 (verbatim)

Verdict: BLOCKED
Summary: [Certain] Ketika API mengembalikan `409 BOARD_READ_ONLY` lalu pemuatan ulang gagal, papan masih menampilkan kontrol edit. Metode, jalur, dan body untuk 11 operasi klien cocok dengan rute API. Bagian fungsional menghasilkan tiga temuan, sementara audit kerentanan dan penilaian OWASP belum tercakup.

Findings:

- id: F1
  severity: medium
  rule: BR6, DS-O03
  path: apps/web/src/features/ticket/board/use.board.ts:79
  evidence: GET menyimpan `can_edit: true`. Sesi lain menyelesaikan tiket, lalu penulisan berikutnya mendapat `409 BOARD_READ_ONLY`. Klien menampilkan pesan dan meminta GET ulang. Jika GET gagal, `board-tab.tsx:70` tetap memakai `can_edit: true` dari cache. Tombol tambah, menu edit, dan drag tetap aktif.
  fix: Saat menerima `BOARD_READ_ONLY`, segera nonaktifkan penulisan di cache sampai GET berhasil memperbarui `can_edit`. Uji urutan GET editable → write 409 → GET 500 → GET berhasil.
- id: F2
  severity: low
  rule: FD03
  path: apps/web/src/features/ticket/board/board.errors.ts:30
  evidence: Semua respons 404 pada penulisan menampilkan “Kartu atau kolom sudah tidak ada.” `POST /board` dapat menerima `TICKET_NOT_FOUND` sebelum API memeriksa papan. Operasi itu tidak menyebut kartu atau kolom. `BOARD_NOT_FOUND` juga mendapat pesan yang sama.
  fix: Gunakan pesan kartu atau kolom hanya untuk `BOARD_CARD_NOT_FOUND` dan `BOARD_COLUMN_NOT_FOUND`. Tampilkan pesan sesuai kode untuk dua 404 lainnya dan pertahankan pemuatan ulang.
- id: F3
  severity: low
  rule: FT02, FD02
  path: apps/web/src/features/ticket/board/board.service.ts:12
  evidence: Tipe `ResponseTicketBoardDTO` menyatakan timestamp sebagai `Date`. `apiFetch` mengembalikan string hasil JSON tanpa menjalankan `zDate`. Tes klien memakai fixture dengan `Date`, sehingga melewatkan perbedaan itu. Tampilan saat ini menerima kedua bentuk lewat `ParseDate`.
  fix: Parse respons GET dan penulisan dengan skema bersama sebelum mengembalikan DTO. Uji dengan fixture JSON yang memakai timestamp ISO.

Coverage: Kontrak `@ticketing/shared`, rute dan controller board, bagian layanan yang membentuk respons dan mengatur transaksi, model dan migrasi Prisma, serta layanan, kueri, hook, dan dialog frontend. Saya mencocokkan `api.md` dan matriks N6 dengan metode, jalur, body, dan penanganan respons klien. Saya memeriksa aturan status dan PIC untuk `can_edit`, sumber hitungan `progress.total - progress.done` di dialog resolve, serta kasus 401 dan 403 yang dinyatakan oleh tes rute. Form board memakai validator field dari skema bersama.

### Coverage (owasp.md)

- Idempotency: n/a. Board tidak memposting stok, uang, atau dokumen. API mendokumentasikan bahwa pengulangan create board memberi `BOARD_EXISTS` dan pengulangan create card menambah kartu.
- Race conditions: found, F1 pada sinkronisasi UI. Untuk transaksi database, saya membaca skenario dua create pada 199 kartu dan skenario resolve yang commit sebelum penulisan board.
- N+1: not found pada jalur yang diperiksa. Layanan membaca kartu dan kolom per papan, lalu membentuk kelompok dalam memori. Tes layanan web memeriksa panggilan API untuk tiap operasi.
- A01 Access control / API1 / API5 / API7: belum dinilai sebagai audit kerentanan. Tenant isolation n/a menurut S09.
- A02 Misconfiguration / API8: belum dinilai.
- A03 Supply chain: belum dinilai.
- A04 Cryptography: belum dinilai.
- A05 Injection: belum dinilai.
- A06 Insecure design / API6: belum dinilai.
- A07 Authentication / API2: belum dinilai. Pemeriksaan fungsional terbatas pada ekspektasi status dalam tes rute.
- A08 Data integrity: pemeriksaan fungsional mencakup primary key board, foreign key gabungan, indeks parsial kolom selesai, serta kasus batas dalam tes migrasi dan konkurensi. Penilaian OWASP belum dilakukan.
- A09 Logging and alerting: belum dinilai.
- A10 Exceptional conditions: found, F1 dan F2 pada respons UI terhadap penolakan API.
- API3 Object properties: belum dinilai sebagai audit kerentanan. Bentuk request dan response diperiksa untuk kecocokan kontrak.
- API4 Resource consumption: belum dinilai.
- API9 Inventory: diperiksa secara fungsional. Sebelas operasi klien memiliki padanan pada rute board dan `api.md`. Inventaris deploy belum dinilai.
- API10 Third-party APIs: n/a untuk jalur board yang diperiksa. Klien memanggil API Ticketing dan layanan membaca database.

Limitations: Review ini statis dan read-only. Saya tidak menjalankan tes atau gate. `team:whoami` gagal karena `origin/dev` tidak terjangkau. Saya tidak menuntaskan pembacaan setiap file tes atau checklist keamanan, sehingga hasil ini belum memenuhi syarat persetujuan CODE seluruh slice.

## Reviewer reply S2 (verbatim)

Verdict: BLOCKED
Summary: [Certain] Dokumentasi perpindahan kartu menjanjikan pesan pada field “Kolom”, tetapi hasilnya bergantung pada kapan penghapusan kolom diketahui klien. Pemeriksaan fungsional juga menemukan perbedaan pada kanal pesan, teks UI, dan deskripsi Postman. Audit keamanan operasional yang diwajibkan untuk menyelesaikan review ini belum dilakukan.

Findings:

- id: F1  
  severity: medium  
  rule: AC27, DS-O04  
  path: docs/modules/ticket/board/ui.md:150  
  evidence: Jika editor lain menghapus kolom sebelum klien memperbarui daftar, `move-card-dialog.tsx:38–46` tetap mengirim permintaan dan langsung menutup dialog. Respons `BOARD_COLUMN_NOT_FOUND` hanya menghasilkan toast dan refetch melalui `use.board.ts:79–85,101–103`. Tes `board-dialogs.test.tsx:99–111` hanya mencakup penghapusan yang sudah diketahui klien sebelum submit.  
  fix: Pertahankan dialog sampai hasil mutasi tersedia. Petakan `BOARD_COLUMN_NOT_FOUND` ke field “Kolom”, muat ulang pilihan, dan uji respons tersebut saat kolom masih ada di daftar lokal.

- id: F2  
  severity: low  
  rule: DS-M01  
  path: docs/modules/ticket/board/ui.md:207  
  evidence: Baris States menetapkan toast untuk `BOARD_READ_ONLY` pada semua write. Baris 191 menetapkan dialog `Alert` untuk tambah atau ubah nama kolom. `use.board.ts:110–123` menahan toast tersebut dan `column-dialog.tsx:46–50,72–74` menampilkan pesan di dialog.  
  fix: Cantumkan pengecualian form kolom pada baris States agar setiap respons memiliki kanal yang jelas.

- id: F3  
  severity: low  
  rule: -  
  path: docs/modules/ticket/board/ui.md:51  
  evidence: Dokumen menyebut `dataUpdatedAt` sebagai acuan waktu untuk menampilkan tab. `ticket-detail-page.tsx:80–86` membandingkan `readAt` dengan `openedAt`. `use.board.ts:68–76` mempertahankan `readAt` ketika respons write memperbarui cache.  
  fix: Dokumentasikan `readAt` dari GET sebagai acuan dan jelaskan bahwa respons write mempertahankan nilainya.

- id: F4  
  severity: low  
  rule: DS-A02, DS-W02  
  path: docs/modules/ticket/board/ui.md:68  
  evidence: Inventaris teks melewatkan label “Memuat papan” dan “Progres papan” (`board-tab.tsx:64,108`), tooltip “Geser kolom …” dan “Menu kartu …” (`board-column.tsx:66–71`, `board-card.tsx:91–97`), serta judul “Detail kartu”, label metadata, dan teks tunggu dialog (`card-dialog.tsx:37–40,56–57,112–127`, `column-dialog.tsx:62–79`). Inventaris juga melewatkan opsi “Tanpa pelaksana” (`board-form.schema.ts:69–75`), instruksi dan pengumuman drag selain contoh yang tercantum (`board.announcements.ts:6–32`), serta beberapa pesan kegagalan (`board.errors.ts:9,18–23,29`).  
  fix: Lengkapi teks dan keadaan pemicunya, termasuk teks aksesibilitas. Rujuk kontrol bersama untuk teks bawaan seperti placeholder dan pencarian.

- id: F5  
  severity: low  
  rule: BR3, BR5, BR6, BR15  
  path: apps/api/docs/postman/ticketing.postman_collection.json:1180  
  evidence: Deskripsi write berulang menyebut `ticketing:ticket:assign (any ticket)` tanpa prasyarat akses baca dan kondisi tiket. Referensi API mencantumkan kedua prasyarat tersebut. Deskripsi Update card di baris 1471 juga menyatakan pelaksana harus PIC atau pendamping, sedangkan schema menerima `null` dan `board.service.ts:427–431` menerima pelaksana tersimpan yang tetap sama.  
  fix: Nyatakan prasyarat semua write di deskripsi folder. Jelaskan bahwa `null` mengosongkan pelaksana dan validasi keanggotaan berlaku untuk nilai baru yang berbeda.

- id: F6  
  severity: low  
  rule: BR21  
  path: docs/modules/ticket/board/flow.md:128  
  evidence: Alur mencatat `updated_at = now()` untuk reorder. `board.service.ts:225,254` memakai `statement_timestamp() AT TIME ZONE 'UTC'`. Perbedaannya penting saat mutasi menunggu lock. Tes `board-race.service.test.ts:198,214` memeriksa bahwa timestamp mutasi yang menunggu tidak mendahului mutasi yang selesai lebih dulu.  
  fix: Catat timestamp statement pada alur reorder kartu dan kolom.

Coverage: Pemeriksaan statis pada `8059ef45` terhadap `882d610f`, mencakup dokumen modul board, bagian Ticket board di RBAC, entri PRD, perubahan peta database, serta 11 metode dan path Postman. Saya mencocokkan catatan tersebut dengan route, controller, schema bersama, dan bagian service terkait. Pemeriksaan UI mencakup komponen board, integrasi tab dan resolve, pesan, dialog, drag, dan indikator “Kolom selesai”. Saya meninjau referensi tes AB, matriks 401/403, serta tes terpilih untuk dialog, antrean mutasi, dan pemetaan request.

### Coverage (owasp.md)

- Idempotency: n/a. S11 tidak mewajibkan key untuk mutasi board. `api.md:49–51` mencatat hasil pengulangan create board dan create card.
- Race conditions: not found pada skenario yang diperiksa. Tes mencakup 20 create pada 199 kartu, kedua urutan hapus kolom dan pindah kartu, serta dua perubahan penanda selesai.
- N+1: not found pada jalur yang diperiksa secara statis. Service mengambil kolom dan kartu per board. Tes klien memeriksa jumlah dan argumen panggilan `apiFetch`.
- A01 Access control / API1 / API5 / API7: audit operasional tidak dilakukan. Isolasi tenant n/a per S09.
- A02 Misconfiguration / API8: audit operasional tidak dilakukan.
- A03 Supply chain: tidak diverifikasi dalam slice ini.
- A04 Cryptography: tidak diverifikasi dalam slice ini.
- A05 Injection: audit operasional tidak dilakukan.
- A06 Insecure design / API6: audit operasional tidak dilakukan.
- A07 Authentication / API2: audit operasional tidak dilakukan.
- A08 Data integrity: skenario fungsional terkait lock dan perubahan data tercakup pada pemeriksaan Race conditions. Audit operasional tidak dilakukan.
- A09 Logging and alerting: audit operasional tidak dilakukan.
- A10 Exceptional conditions: pesan dan kanal kegagalan UI diperiksa. Audit operasional tidak dilakukan.
- API3 Object properties: bentuk request dan respons dibandingkan dengan schema bersama. Audit operasional tidak dilakukan.
- API4 Resource consumption: batas jumlah kolom dan kartu diperiksa sebagai aturan produk. Audit operasional tidak dilakukan.
- API9 Inventory: 11 metode dan path dicocokkan dengan route, dokumentasi API, dan Postman.
- API10 Third-party APIs: n/a untuk alur board yang diperiksa. Komponen memanggil API Ticketing.

Limitations: Saya tidak dapat melakukan audit keamanan operasional atau menandatangani cakupan OWASP sebagai pemeriksaan keamanan lengkap. Pembacaan penuh semua file tes dan verifikasi visual belum selesai. Saya tidak menjalankan tes atau gate dan tidak mengubah berkas.

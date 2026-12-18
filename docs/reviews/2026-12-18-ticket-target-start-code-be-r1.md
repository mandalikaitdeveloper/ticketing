# CODE review be r1 — ticket-target-start

- Reviewed commit: `feb528190e0aefbf73c67b17d2eab86d9e085e81` (be track, diff from fork `f423ea7`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`

## Reply

Verdict: REVISE  
Summary: **[Certain]** Tes N5 dapat lulus ketika SQL menghilangkan tiket yang seharusnya tampil. Selain itu, layanan membaca jam dua kali, menolak sebagian `start_at` yang sah, dan mengirim pesan AC80 yang berbeda dari spesifikasi.

Findings:

- id: F1  
  severity: medium  
  rule: T10, N5  
  path: apps/api/src/test/it-calendar/it-calendar.service.test.ts:424  
  evidence: Tes menghitung `pureTouches` dari baris hasil SQL. Jika SQL keliru membuang tiket, `row` menjadi `undefined`, `pureTouches` menjadi `false`, dan `listEntries` juga kosong. Tes tetap lulus.  
  fix: Hitung `calendarBar` langsung dari fixture sebelum kueri. Tetapkan jendela yang wajib menampilkan tiket, lalu periksa hasil `candidateQuery` dan `listEntries` terhadap ekspektasi tersebut.

- id: F2  
  severity: medium  
  rule: N7, AC79  
  path: apps/api/src/modules/application/ticket/ticket.service.ts:810  
  evidence: `assignTicket` menyimpan `now` permintaan, tetapi memanggil `detailOf` tanpa `now`. Akibatnya, `toTicketDetail` membaca `businessNow()` lagi pada baris 111. Pola yang sama muncul pada baris 869, 910, dan 1009. Jika transaksi melewati batas `target_at`, respons dapat langsung menandai tiket terlambat berdasarkan waktu kedua.  
  fix: Teruskan `now` permintaan ke `detailOf`, termasuk melalui `unchangedDetail`. Uji `planned_start_at` dan `target_mark` dengan jam permintaan dan jam pemetaan di kedua sisi batas target.

- id: F3  
  severity: medium  
  rule: T9, BR28, BR30  
  path: apps/api/src/modules/application/ticket/ticket.service.ts:415  
  evidence: Guard menolak `9999-12-31T00:00:00Z` karena ujung jendela 400 hari melewati tahun 9999. Bukti keamanan mencatat bahwa pembacaan untuk input persis ini sebelumnya berhasil. Pada tiket `project`, respons yang ditentukan cukup mengembalikan anchor dan `suggested_at: null`, tetapi guard menghasilkan 422 sebelum layanan membaca jenis tiket. Tes F1 hanya memeriksa kasus `23:59:59Z`.  
  fix: Pertahankan respons untuk anchor yang dapat diproses. Tangani batas representasi di pembaca jendela libur, dan lewati pembacaan libur untuk tipe manual. Uji kedua timestamp dari bukti keamanan.

- id: F4  
  severity: low  
  rule: AC80  
  path: apps/api/src/modules/application/ticket/ticket.service.ts:717  
  evidence: Layanan mengirim “Target mulai harus lebih dari waktu sekarang.” Spesifikasi pada `docs/modules/ticket/assignment/api.md:154` menetapkan “Pilih waktu mulai setelah waktu sekarang.” Tes route pada `ticket.route.test.ts:1247` hanya memeriksa status dan nama field.  
  fix: Gunakan pesan AC80 dari spesifikasi. Periksa pesan, field `planned_start_at`, dan status 422 pada tes route.

Coverage: Saya membaca 27 berkas diff, termasuk lima berkas produksi, 21 berkas pengujian dan fixture, serta bukti keamanan. Acuan mencakup `AGENTS.md`, konteks produk, bagian modul penugasan dan kalender, ADR 0024, kontrak terkunci, migrasi, T7–T12, N3, N5–N9, dan kebijakan pengujian.

Pada jalur tulis, urutannya sesuai untuk tiket tak ditemukan, versi usang, transisi `change_start`, validasi staf, aturan 4b-1–4b-4, lalu penulisan. Q10 berlaku hanya saat `new`. Nilai terjadwal yang tetap melewati pemeriksaan waktu mendatang. Riwayat menyimpan kunci yang berubah. `allowed_actions` membatasi `change_start` pada tiket `new` dengan penanggung jawab dan grant `ticket:assign`.

SQL kalender dan `calendarBar` menggunakan awal terjadwal untuk tiket `new`, dengan fallback ke waktu penugasan. Keduanya menggunakan awal aktual setelah pekerjaan dimulai. Saran memakai hari Jakarta dari anchor, `MANUAL_TARGET_TYPES` untuk `project` dan `procurement`, serta `proposeWithHolidays` dengan hasil `null` saat pencarian habis. Setiap berkas produksi yang berubah memiliki tes terkait.

### Coverage (owasp.md)

- Idempotency: Pengiriman ulang assign dengan versi lama menghasilkan 409 sebelum penulisan kedua. Tes AC50 memeriksa satu efek.
- Race conditions: Dua admin menyimpan awal berbeda dengan versi sama. Row lock dan pemeriksaan versi menyisakan satu pemenang serta satu riwayat pada AC92. Tes migrasi memeriksa kedua CHECK dan pengecualian Q10.
- N+1: Satu jendela kalender dengan banyak tiket memakai satu kueri kandidat. Saran mengambil maksimal 400 tanggal libur melalui satu kueri.
- A01 Access control / API1 / API5 / API7: AB19 mencakup penolakan Requester. AB21 memeriksa `can_open: false` dan `detail: null` untuk tiket orang lain. Jalur ini tidak menerima URL tujuan.
- A02 Misconfiguration / API8: Diff tidak mengubah konfigurasi, CORS, atau header.
- A03 Supply chain: Diff tidak mengubah dependensi atau lockfile.
- A04 Cryptography: Diff tidak mengubah kunci, token, atau operasi kriptografi.
- A05 Injection: Kueri kalender menggunakan parameter Prisma dalam tagged SQL. Perubahan memilih kolom dan ekspresi SQL tetap.
- A06 Insecure design / API6: Server menentukan aktor, status, dan waktu mode `now`. AB20 memeriksa `STALE_VERSION` sebelum penolakan transisi. F2 mencakup konsistensi jam respons.
- A07 Authentication / API2: Tes route mencakup 401 pada assign, reassign, change-priority, dan target-suggestion.
- A08 Data integrity: Transaksi menyatukan perubahan tiket, kenaikan versi, dan riwayat. Kedua CHECK menjaga prasyarat penanggung jawab dan urutan waktu saat `new`.
- A09 Logging and alerting: Controller menunggu `logActivity` untuk setiap mutasi aktual. Perubahan jadwal dan prioritas memiliki uraian masing-masing. Diff tidak mengubah alerting.
- A10 Exceptional conditions: F3 mencatat penolakan anchor sah. F4 mencatat perbedaan pesan validasi. Guard pencarian hari kerja mengembalikan `null` dan mencatat peringatan.
- API3 Object properties: Skema bersama memvalidasi pasangan input mulai. Mapper detail dan antrean mengembalikan `planned_start_at`. Kalender mempertahankan pembatasan detail AB21.
- API4 Resource consumption: Pembacaan hari libur dibatasi 400 baris. Kueri kandidat mempertahankan batas kalender ditambah satu untuk mendeteksi kelebihan.
- API9 Inventory: Perubahan memperluas endpoint yang sudah terdaftar. Rencana menempatkan pembaruan Postman pada tahap ARC.
- API10 Third-party APIs: Jalur yang berubah tidak menambahkan panggilan eksternal.

Limitations: Review ini bersifat statis terhadap diff `f423ea7..feb528190e0aefbf73c67b17d2eab86d9e085e81` dan berkas worktree. Sesuai instruksi, saya tidak menjalankan Git, tes, atau gate, serta tidak mengubah berkas. Hasil eksekusi dalam bukti keamanan berasal dari builder.
## Dispositions (ARC)

- F1–F3 (medium) — accepted. Fix dispatch to BE. F3 also allows `internal/holiday-window.shared.ts` (BE module path).
- F4 (low) — accepted (cheap): the AC80 message of api.md.

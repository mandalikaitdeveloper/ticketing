# PLAN review r1 — ticket-kanban

- Reviewed commit: `063b1b84c0150556c7f6a939889b96ca0a4b0a00`
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Author: Claude Code (`claude-opus-5-5`)
- Prompt: `/tmp/ticket-kanban/plan-r1.txt`; raw output `/tmp/ticket-kanban/plan-r1.out`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] T4 menjalankan suite migrasi sebelum perubahan reset yang dibutuhkan suite tersebut. Rencana juga menetapkan validator tanggal yang berbeda dari kontrak yang disetujui dan belum memberi satu pemilik yang sah untuk setiap perubahan.

Findings:
- id: F1
  severity: high
  rule: L144
  path: docs/plans/2026-12-25-ticket-kanban.md:49
  evidence: T4 menerapkan migrasi lalu menjalankan seluruh `test:migration`. T7 baru memperbarui reset setelah contract lock. Suite yang ada memanggil `resetDatabase` (`apps/api/src/test/migration/ticket-helpers.migration.test.ts:104`). Perintah `TRUNCATE` saat ini tidak menyertakan tabel papan yang mereferensikan `tickets` (`apps/api/src/test/setup.ts:17`, `docs/modules/ticket/board/data.md:51–53`). PostgreSQL menolak reset meskipun tabel papan kosong. T7 juga memberikan reset kepada BE, sedangkan `docs/team.md:293` menetapkan ARC sebagai pemilik.
  fix: Tetapkan ARC sebagai pemilik reset. Selesaikan perubahan reset sebelum suite migrasi penuh. Catat pengecualian §6.2 untuk perubahan ini, atau jadwalkan suite penuh setelah perubahan reset ARC.

- id: F2
  severity: high
  rule: H01
  path: docs/plans/2026-12-25-ticket-kanban.md:82
  evidence: N3 memilih `zDate`. Validator itu menerima timestamp dan menghasilkan `Date` (`packages/shared/src/lib/boundary.ts:42–52`). Kontrak yang disetujui menetapkan `zCalendarDate`, menolak timestamp, dan mempertahankan string `YYYY-MM-DD` (`docs/modules/ticket/board/api.md:12–15`).
  fix: Pakai `zCalendarDate` untuk nilai `target_date` pada request dan response. Uji penolakan timestamp, penerimaan `null`, dan round-trip tanggal tanpa pergeseran hari.

- id: F3
  severity: medium
  rule: §6.2
  path: docs/plans/2026-12-25-ticket-kanban.md:49
  evidence: T4 dan baris ownership contract memberi ARC `apps/api/src/test/migration/ticket-board.migration.test.ts`. §6.2 melarang contract lock menulis di `apps/api/src/`. `docs/team.md:288–295` memberikan path tes migrasi ini kepada BE.
  fix: Beri BE kepemilikan tes migrasi dan tempatkan tugasnya sebelum verifikasi yang memerlukan tes tersebut. Bedakan bukti contract lock dari bukti suite migrasi penuh.

- id: F4
  severity: medium
  rule: D01
  path: docs/plans/2026-12-25-ticket-kanban.md:75
  evidence: N1 memasukkan `ticket_board_columns_one_done` ke SQL manual. Desain menetapkan indeks parsial itu di `schema.prisma`, sehingga `migrate diff` sudah membuatnya (`docs/modules/ticket/board/data.md:52–57`). Menambahkannya lagi dapat menggagalkan deploy.
  fix: Batasi SQL manual pada indeks ekspresi dan empat `CHECK`. Periksa bahwa SQL akhir mendefinisikan indeks parsial tersebut sekali.

- id: F5
  severity: medium
  rule: L148
  path: docs/plans/2026-12-25-ticket-kanban.md:84
  evidence: N3 hanya mencatat assertion objek penuh di `scope.test.ts:57`. Assertion lain di `packages/shared/src/rbac/scope.test.ts:103–108` juga membandingkan seluruh objek dan akan gagal saat dua keluarga ditambahkan.
  fix: Catat kedua assertion dalam T4. Uji bahwa key kosong dan key tidak dikenal menolak akses pada kedua keluarga baru.

- id: F6
  severity: medium
  rule: S05
  path: docs/plans/2026-12-25-ticket-kanban.md:54
  evidence: T9 mengaitkan AC8, AC10, dan AB12 dengan `BOARD_EDIT_FORBIDDEN`. Ketiganya memakai akun tanpa key write, sehingga guard menolak sebelum service (`docs/modules/ticket/board/README.md:215–217,271`). `BOARD_EDIT_FORBIDDEN` berasal dari service setelah scope baca lolos (`docs/modules/ticket/board/api.md:19–22,80–82`).
  fix: Pisahkan fixture untuk 403 guard, 404 scope baca, dan 403 `BOARD_EDIT_FORBIDDEN`. Untuk kasus terakhir, gunakan pembaca `read-all` dengan `work` yang berada di luar tim tiket dan tanpa `assign`.

- id: F7
  severity: medium
  rule: L062
  path: docs/plans/2026-12-25-ticket-kanban.md:54
  evidence: API yang disetujui menyerahkan matriks error per endpoint kepada plan (`docs/modules/ticket/board/api.md:96–104`). T9 hanya mencantumkan kelompok status. Rencana belum memetakan cabang `BOARD_NOT_FOUND`, error entitas, atau prioritas error ke endpoint dan tes.
  fix: Tambahkan matriks 11 endpoint dengan status sukses, bentuk body, kode error yang berlaku, dan tes untuk setiap cabang. Sertakan kasus dua error yang berlaku sekaligus.

- id: F8
  severity: medium
  rule: T11
  path: docs/plans/2026-12-25-ticket-kanban.md:88
  evidence: N4 mengklaim cakupan AB1–AB12. T8 menyebut race AC26, yang memakai dua request, sedangkan AB5 menetapkan 20 request paralel. T13 mencantumkan AC25 untuk judul kartu, sementara AB8 juga mencakup nama kolom (`docs/modules/ticket/board/README.md:233,264–267`).
  fix: Petakan setiap AB ke tes tertentu. Tambahkan skenario 20 create pada 199 kartu dan verifikasi bahwa nama kolom serta judul kartu dirender sebagai teks.

- id: F9
  severity: medium
  rule: BR21
  path: docs/plans/2026-12-25-ticket-kanban.md:54
  evidence: T9 memeriksa baris activity log per write. Desain juga menetapkan dua hasil khusus. Gagal insert log harus mempertahankan perubahan dan mencatat data audit ke server log. Menyetel ulang kolom yang sudah done tidak menulis log (`docs/modules/ticket/board/README.md:193,323`, `docs/modules/ticket/board/flow.md:133–138`).
  fix: Tambahkan verifikasi untuk kegagalan insert log dan operasi done tanpa perubahan. Periksa hasil respons, keadaan papan, dan keluaran audit pada keduanya.

- id: F10
  severity: medium
  rule: L007
  path: docs/plans/2026-12-25-ticket-kanban.md:53
  evidence: T8 menyebut AC37 dengan tiga assertion atas tiket, tetapi tidak menyebut keberhasilan resolve dengan versi semula. T7 menempatkan seluruh AC31 di tes read, padahal AC31 juga mewajibkan edit setelah helper keluar. T7 juga menempatkan AC33 di level service papan, padahal AC33 mencakup Dasbor IT dan notifikasi (`docs/modules/ticket/board/README.md:238–244`).
  fix: Petakan bagian baca dan tulis AC31 secara terpisah. Tambahkan resolve dengan versi semula untuk AC37 dan verifikasi Dasbor IT serta notifikasi untuk AC33.

- id: F11
  severity: medium
  rule: FQ01
  path: docs/plans/2026-12-25-ticket-kanban.md:57
  evidence: T12 memeriksa `setQueryData` dan rollback satu move. Desain juga mensyaratkan satu mutation scope per tiket, pembatalan GET sebelum cache ditulis, dan satu invalidasi setelah antrean kosong (`docs/modules/ticket/board/ui.md:93–100`). Tanpa verifikasi ini, GET yang dimulai di antara dua write bisa menimpa hasil yang lebih baru.
  fix: Tambahkan tes hook dengan dua mutasi dan GET tertunda. Periksa urutan write, cache akhir, dan jumlah invalidasi, termasuk saat salah satu mutasi gagal.

- id: F12
  severity: medium
  rule: FS01
  path: docs/plans/2026-12-25-ticket-kanban.md:58
  evidence: T13 hanya menyebut tab tersembunyi tanpa key IT. Desain juga mewajibkan 200 baru pada kunjungan tersebut untuk pengguna dengan key IT (`docs/modules/ticket/board/ui.md:46–55`). T13 menambah `?tab=papan`, sedangkan route yang ada memilih tab dan mengatur pagination lewat hash (`apps/web/src/app/(application)/ticket/$number.tsx:40–47`).
  fix: Tetapkan interaksi `?tab=papan` dengan hash dan pagination yang ada. Uji tautan langsung dengan cache lama, respons 200 baru, 404 setelah akses hilang, dan navigasi Balasan serta Riwayat.

- id: F13
  severity: medium
  rule: FU10
  path: docs/plans/2026-12-25-ticket-kanban.md:59
  evidence: T14 hanya menetapkan `resolve-dialog.tsx` untuk menaruh peringatan di atas field solusi. Komponen itu hanya meneruskan props ke `WorkTextDialog`, yang memiliki field solusi dan belum menyediakan slot peringatan (`apps/web/src/features/ticket/work/components/work-text-dialog.tsx:29–41,74–89`). T14 juga tidak menjalankan tes dialog yang sudah memakai `ResolveDialog` (`apps/web/src/test/ticket/work/text-dialogs.test.tsx:31–37`).
  fix: Beri FE kepemilikan perubahan pada `work-text-dialog.tsx` dan cantumkan `frontend-design`. Jalankan tes dialog yang ada. Uji bahwa PIC tanpa scope baca tidak memicu GET dan bahwa resolve tetap bisa dikirim.

- id: F14
  severity: medium
  rule: L135
  path: docs/plans/2026-12-25-ticket-kanban.md:59
  evidence: T14 mewajibkan parity ketat setelah merge BE, tetapi hanya bergantung pada T12. Worktree FE berasal dari contract SHA. Merge BE ke branch induk tidak memasukkan route BE ke worktree tersebut (`docs/plans/2026-12-25-ticket-kanban.md:102`). Skill menetapkan parity non-strict di worktree FE dan parity ketat setelah integrasi (`.agents/skills/feature-plan/SKILL.md:153–157`).
  fix: Jalankan parity non-strict pada worktree FE. Letakkan parity ketat di checkpoint integrasi dengan dependensi pada kedua merge dan sebutkan branch tempat perintah dijalankan.

- id: F15
  severity: medium
  rule: §7
  path: docs/plans/2026-12-25-ticket-kanban.md:56
  evidence: T11 dan T16 menempatkan merge pada hand-off milik BE dan FE. `docs/team.md:309` meminta ARC menggabungkan track PR. Flow juga meminta BE dan FE menulis baris ledger pada track PR masing-masing, sementara ownership plan hanya mencantumkan ledger untuk `docs` dan `qa` (`docs/ai-development-flow.md:498–503`).
  fix: Akhiri tugas BE dan FE saat track PR dan hand-off siap. Beri ARC langkah merge pada branch fitur. Catat hak append-only ledger untuk setiap posisi pada branch yang sesuai.

- id: F16
  severity: medium
  rule: docs/team.md
  path: docs/plans/2026-12-25-ticket-kanban.md:62
  evidence: T17 memberikan `apps/api/docs/DATABASE.md` kepada ARC. Tabel kepemilikan menetapkan pengecualian ARC untuk Postman, sedangkan `DATABASE.md` mengikuti `apps/api/**` milik BE (`docs/team.md:268–295`).
  fix: Jadwalkan pembaruan `DATABASE.md` pada track BE sebelum hand-off. Pertahankan modul docs, PRD, dan Postman pada tugas records ARC.

- id: F17
  severity: medium
  rule: docs/team.md
  path: docs/plans/2026-12-25-ticket-kanban.md:39
  evidence: Plan menempatkan gate penuh di `branch-finish`, yang baru muncul setelah sign-off T22. `docs/team.md:310` menetapkan gate penuh setelah records, sebelum CODE branch review dan laporan QA. Dependensi T19 dan T20 hanya menunggu T18.
  fix: Jadikan gate penuh checkpoint QA setelah records dan sebelum CODE branch review serta laporan QA. Catat bukti untuk SHA akhir agar `branch-finish` dapat menggunakannya kembali.

- id: F18
  severity: low
  rule: T02
  path: docs/plans/2026-12-25-ticket-kanban.md:54
  evidence: T9 menambah 11 baris route-key, tetapi pembentuk URL tes tidak mengganti `:columnId` atau `:cardId` dengan UUID (`apps/api/src/test/ticket/route-keys.route.test.ts:17–28`). Kasus key sah dapat lulus dengan 422 akibat placeholder literal.
  fix: Beri T9 kepemilikan pembentuk URL tes untuk mengganti kedua parameter. Gunakan UUID dan body valid pada verifikasi cabang yang harus mencapai service.

Coverage: Seluruh plan dan lima dokumen desain papan. Saya memeriksa BR1–BR26, AC1–AC44, AB1–AB12, skill `feature-plan`, flow §6.2–6.3, dan aturan BE/FE yang dirujuk. Saya mencocokkan path utama dan direktori induknya, skrip paket, glob Vitest, pemanggil `ticketScope`, tabel route-key, reset database, route dan dialog tiket, serta tabel RBAC. Glob yang tercantum mencakup path tes yang direncanakan.

Limitations: Review ini memakai pembacaan statis. SHA worktree tidak diverifikasi dengan Git. Saya tidak menjalankan tes, gate, migrasi, atau browser.

## Dispositions (author)

All accepted. The task table is rewritten (T1–T25).

- F1 high — `apps/api/src/test/setup.ts` moves into T4 (ARC owns it, `docs/team.md` → Path ownership); T4 runs the existing migration suite after the reset change.
- F2 high — N3 uses `zCalendarDate` in the request and a `YYYY-MM-DD` string in the answer; the shared test refuses a timestamp and accepts `null`.
- F3 medium — the migration test is BE task T7 (`apps/api/**` is BE); T4 keeps the existing suite as its evidence.
- F4 medium — N1 limits the hand SQL to the expression unique and four CHECKs and checks the partial unique appears once.
- F5 medium — N3 names `scope.test.ts` lines 57 and 103–108 and the no-key / unknown-key cases.
- F6 medium — N5 separates guard 403, scope 404, and `BOARD_EDIT_FORBIDDEN` fixtures.
- F7 medium — N6 holds the per-endpoint error matrix with the precedence cases.
- F8 medium — N7 maps every AB to a task; T9 has 20 parallel creates at 199; T15 checks column names and card titles as text.
- F9 medium — T10 tests a failed log insert (`spyOn`) and T9 the done-mark no-op without a log row.
- F10 medium — AC31 split into read (T8) and write (T9); AC37 adds the resolve with the old version; AC33 checks notifications and the Dasbor IT in T10.
- F11 medium — T14 tests two mutations with a delayed `GET`, one invalidation, and a failed mutation.
- F12 medium — the route uses the URL hash for tabs (`$number.tsx:41-47`); ui.md now says `#papan`, and T15 tests the direct link, a stale cached 200, a 404, and `#balasan` / `#riwayat` with `page` and `reply_page`.
- F13 medium — T16 owns `work-text-dialog.tsx` (slot), adds `frontend-design`, and runs `text-dialogs.test.tsx`.
- F14 medium — T16 runs non-strict parity; strict parity moves to ARC T18 after both merges.
- F15 medium — BE and FE hand off a ready branch; ARC merges in T18 and writes the `hand-off <track>` rows; every position appends ledger rows (Per position).
- F16 medium — `apps/api/docs/DATABASE.md` moves to BE T10.
- F17 medium — QA T21 runs the full gate after the records commit, before the CODE branch review and the QA report.
- F18 low — route params renamed `:column_id`, `:card_id` (api.md, ui.md, flow.md); T10 owns `urlOf` in `route-keys.route.test.ts`.

Open high or medium after r1: none (fixed in the r2 commit). Candidate lesson L245: "Before a design names a URL param for a tab, read how the route selects tabs (hash or search)" (F12).

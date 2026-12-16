# Review: rename-drp-to-ticketing — PLAN r2 (delta)

Reviewed commit: `b75669c` (delta `a78fe35..b75669c`) · Reviewer: Codex CLI 0.172.0, model `gpt-6.2-astra`, effort `high`, `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`) · Prompt: `/tmp/rename-drp-to-ticketing/plan-r2.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] T0 belum membuktikan target migrasi sebelum penulisan, dan T13 dapat mengirim koleksi Postman saat menjalankan verifikasi. Beberapa pemeriksaan juga dapat lulus meskipun manifest ERP tidak valid, rute lama masih tersedia, atau kasus QA masih terblokir.

Findings:

- id: F1
  severity: high
  rule: ADR 0011 keputusan 9, AC4
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:94`
  evidence: T5 mengubah contoh konfigurasi Redis. Jika `REDIS_DB` tidak disetel, `apps/api/src/config/env.ts:37` tetap memilih indeks `0`. Klien Redis dan BullMQ memakai nilai tersebut. AC4 memeriksa contoh konfigurasi, bukan indeks efektif yang dipakai registry, sesi, dan antrean.
  fix: Wajibkan indeks eksplisit pada host bersama. Verifikasi indeks efektif untuk pengembangan dan tes, lalu buktikan isolasi registry, sesi, dan antrean memakai dua indeks uji.

- id: F3
  severity: high
  rule: flow §6.4, testing-policy
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:90`
  evidence: T0 meminta `prisma migrate deploy` dan `migrate status` pada dua database tanpa menetapkan `DATABASE_URL` per pemanggilan. Prisma membaca `.env` melalui `apps/api/prisma.config.ts:3`. Kedua perintah dapat berhasil pada database pengembangan sementara `ticketing_test` tetap kosong. Helper sebelum T5 hanya menerima `drp_test` pada `apps/api/scripts/prisma-test-target.sh:8`.
  fix: Periksa host, port, dan nama database sebelum setiap penulisan. Berikan URL terverifikasi secara eksplisit untuk setiap `deploy` dan `status`. Buat Prisma Client sebelum baseline pada checkout bersih.

- id: F4
  severity: high
  rule: ERP ADR 0006, AC3
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:95`
  evidence: T12 mengambil data dari katalog, level, dan dependensi. Keempat izin yang dipertahankan tidak memiliki `group` pada `packages/shared/src/rbac/permissions.ts:3`. ERP mewajibkan `group` sepanjang 1–50 karakter pada `../ERP-FLAMBOYAN/packages/shared/src/integration/client/catalog/catalog.schema.ts:17`. Keluaran yang hanya menyalin data sumber dapat ditolak seluruhnya.
  fix: Tentukan sumber `group` untuk keempat izin. Uji berkas JSON final terhadap bentuk manifest ERP, termasuk `format`, `app`, `group`, `level`, dan `depends_on`.

- id: F5
  severity: medium
  rule: H07, L148
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:111`
  evidence: Daftar penggantian N1 melewatkan `expect(modules).toContain("drp")` pada `apps/api/src/test/activity-log/permissions.test.ts:9`. Typecheck dan gate paket shared di T2 tidak menjalankan assertion API itu. Diagram ADR juga masih menulis `PERMISSIONS.TICKETING` pada `docs/architecture/0011-ticketing-foundation.md:62`.
  fix: Ubah assertion modul dan jalankan tes tersebut di T2. Samakan diagram ADR dengan `PERMISSIONS.ticketing`.

- id: F6
  severity: medium
  rule: L055, AC1–AC3
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:91`
  evidence: T2 mengganti semua literal `"drp:`. Pada `apps/api/src/test/lib/paseto.test.ts:24`, literal itu merupakan hasil dekripsi token historis yang tetap. Penggantian ekspektasi membuat tes gagal di T4. Pemeriksaan yang sama juga menolak fixture izin lama yang diwajibkan T5.
  fix: Batasi penggantian pada kunci aktif. Beri pengecualian spesifik untuk klaim token historis dan fixture penolakan izin lama. Jalankan tes kompatibilitas PASETO di T2.

- id: F9
  severity: medium
  rule: L102, feature-plan Verification
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:94`
  evidence: T5 mengandalkan `check:workflow` untuk konfigurasi CI. `scripts/check-workflow.ts:71` mendefinisikan pemeriksaan dokumen dan skill. Tes lokal dapat lulus ketika URL job, konfigurasi layanan Postgres, atau health check port `55439` masih salah. Nilai tersebut terpisah pada `.github/workflows/sop-gate.yml:293`, `:299`, dan `:305`.
  fix: Verifikasi tuple pengguna, database, dan port pada kedua job CI, termasuk fallback tanpa `.env.test` dan health check. Jalankan perintah root dari direktori root.

- id: F10
  severity: medium
  rule: ADR 0011 keputusan 3, AC4
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:94`
  evidence: Nama `TICKETING-SSO-LOGIN` sudah ditetapkan. T5 hanya mensyaratkan pemeriksaan literal. Helper callback mengirim satu cookie pada `apps/api/src/test/auth/sso/helpers.ts:40`, sehingga penghapusan cookie satelit lain tidak terdeteksi.
  fix: Tambahkan kasus dengan kedua cookie login pada hostname yang sama. Periksa bahwa callback membaca dan menghapus hanya cookie transaksi Ticketing.

- id: F11
  severity: medium
  rule: AC11
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:94`
  evidence: T0 membuat konfigurasi lokal sebelum rename. Contoh awal menetapkan `ERP_OIDC_CLIENT_ID=drp` dan `REFRESH_COOKIE_NAME=DRP-REFRESH-TOKEN` pada `apps/api/.env.example:41` dan `:35`. T5 mengubah default, tetapi tidak menugaskan pembaruan konfigurasi lokal T0. Nilai eksplisit tetap mengalahkan default baru.
  fix: Tetapkan nilai efektif Ticketing pada contoh dan konfigurasi lokal yang disetujui. Periksa `client_id`, callback terdaftar, dan nama refresh cookie melalui konfigurasi tersebut.

- id: F12
  severity: medium
  rule: feature-plan Ownership rules
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:136`
  evidence: T2 dan T12 masih memberi dua track hak menulis `packages/shared/package.json`. T0 harus mengisi `Environment per track`, tetapi BE dilarang menulis rencana pada baris 137. Pemilik rencana baru dijadwalkan setelah T7 dan T11 pada baris 139.
  fix: Tetapkan satu pemilik manifest paket atau dokumentasikan pengalihan kepemilikan saat kontrak dikunci ulang. Tetapkan penulis catatan T0 dan ledger sebelum T2 dimulai.

- id: F14
  severity: medium
  rule: ADR 0011 keputusan 3, AC8
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:99`
  evidence: T9 sudah mencakup aset publik. Ketiga tes yang disebut memeriksa brand, penyimpanan SSO, dan sidebar. Semuanya masih dapat lulus jika `manifest.json` berisi nama lain atau `print-host.html` membuka kanal yang salah.
  fix: Periksa `name` dan `short_name` pada manifest publik. Verifikasi nama kanal yang dibuka print host terhadap protokol dalam skill `print-report`.

- id: F16
  severity: high
  rule: AC10
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:102`
  evidence: T13 menjalankan `postman:push` sesungguhnya dengan `env -u POSTMAN_COLLECTION_UID`. Bun dapat memuat UID kembali dari `.env`. Dengan kredensial aktif, skrip mencapai `PUT` pada `apps/api/scripts/sync-postman.ts:53`. Tanpa API key, skrip sudah keluar pada baris 39, sehingga exit nonzero juga dapat memberi bukti palsu. UID DRP yang diisi eksplisit masih memenuhi syarat “UID tersedia”.
  fix: Uji validasi dengan konfigurasi terisolasi, API key dummy, dan transport tiruan. Periksa alasan penolakan serta nol panggilan jaringan untuk UID kosong dan UID DRP lama. Perbarui petunjuk default UID pada `apps/api/.env.example:66`.

- id: F18
  severity: high
  rule: flow §7, QA sign-off, AC5–AC7
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:108`
  evidence: T19 mengizinkan tanda tangan ketika setiap baris *runnable* lulus. Tabel QA pada baris 79 bahkan mengizinkan `PASS` bersama baris ERP `BLOCKED`. `docs/qa/README.md:60` mewajibkan seluruh baris BB dan WB lulus. T16 juga kehilangan pemeriksaan eksplisit untuk membuka layar yang dipertahankan.
  fix: Pertahankan status terblokir selama ada kasus wajib tanpa bukti. Uji layar yang dipertahankan dengan sesi sah. Minta tanda tangan setelah seluruh baris lulus.

- id: F24
  severity: medium
  rule: AC5, L102
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:61`
  evidence: AC5 menguji `/api/app/warehouse`. Rute aktual adalah `/api/app/warehouses` pada `apps/api/src/modules/application/app.routes.ts:17`. URL tunggal sudah menghasilkan 404 sebelum T4. Pada URL yang benar, sesi sah saja juga tidak menjamin 200 karena rute memeriksa izin dan membaca ERP.
  fix: Daftarkan URL aktual untuk keempat modul. Gunakan sesi berizin dan respons ERP terkendali untuk bukti sebelum penghapusan. Sertakan rute kontrol yang tetap menjawab 200 sesudahnya.

- id: F25
  severity: medium
  rule: AC1, ADR 0011 keputusan 8
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:104`
  evidence: T15 meminta seluruh hasil `git grep -n -i drp` berada pada path N5. Rencana sendiri memuat perintah itu dan nama lama. ADR 0011 mencatat keputusan rename. Keduanya berada di luar daftar N5. Sebaliknya, `DRP_SCOPE_ROOT` pada `scripts/__tests__/default-ports.test.ts:6` merupakan nama aktif yang tidak ditangani T2.
  fix: Pisahkan referensi historis dan fixture yang wajib dipertahankan dari nama aktif. Tetapkan pemilik untuk sisa nama aktif. Buat pemindaian gagal hanya pada hasil di luar pengecualian terperinci.

- id: F26
  severity: medium
  rule: AC3, feature-plan Verification
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:95`
  evidence: Manifest merupakan berkas baru. Sebelum ditambahkan ke indeks, `git diff --exit-code docs/integration/` mengabaikannya. Perintah itu dapat lulus walau dua eksekusi menghasilkan isi berbeda. Tes builder juga belum membuktikan berkas yang diserahkan sama dengan keluarannya.
  fix: Bandingkan byte dari dua hasil generasi. Bandingkan juga keluaran builder dengan berkas JSON yang akan diserahkan kepada admin ERP.

- id: F27
  severity: medium
  rule: L102, feature-plan Verification
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:98`
  evidence: T8 menghapus berkas rute lalu menempatkan typecheck sebelum build web. `apps/web/src/routeTree.gen.ts:21` masih mengimpor rute gudang sampai generator berjalan. Typecheck web hanya menjalankan `tsc --noEmit` pada `apps/web/package.json:16`.
  fix: Jalankan generator rute atau build web segera setelah penghapusan. Periksa diff `routeTree.gen.ts`, lalu jalankan typecheck dan tes.

- id: F28
  severity: medium
  rule: AC4, feature-plan Execution Context
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:90`
  evidence: T0 mencantumkan `PASETO_LOCAL_KEY` lalu memerintahkan “Values recorded in `Environment per track`”. Instruksi itu dapat memasukkan kunci sesi ke rencana terlacak. Templat hanya meminta nama database, indeks Redis, dan port pada `.agents/skills/feature-plan/templates/plan.md:93`.
  fix: Sebutkan metadata yang boleh dicatat. Untuk PASETO, catat hanya bahwa kunci khusus Ticketing telah dibuat dan diverifikasi.

- id: F29
  severity: low
  rule: L055
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:99`
  evidence: T9 menyebut `apps/web/src/test/lib/brand.test.ts` sebagai berkas baru. Berkas itu sudah menguji konfigurasi brand, spasi, fallback, dan objek beku. Assertion lama berada pada baris 14–16.
  fix: Tandai berkas sebagai perubahan. Perbarui ekspektasi fallback dan pertahankan kasus yang sudah ada.

Coverage: Delta `a78fe35..b75669c` diperiksa terhadap disposisi r1, termasuk perubahan ADR, AC1–AC11, task, dependensi, ownership, dan syarat QA. Status r1 **fixed** — F2, F7, F8, F13, F15, F17, F19, F20, F21, F22, F23. Status r1 **not fixed** — F1, F3, F4, F5, F6, F9, F10, F11, F12, F14, F16, F18. F24–F29 merupakan temuan baru pada delta.

Limitations: Review ini statis berdasarkan delta yang diberikan untuk `b75669c`. Saya tidak menjalankan Git, tes, gate, migrasi, login ERP, atau push Postman. Saya tidak membaca konfigurasi rahasia atau mengubah berkas.
## Dispositions (author)

Context change since r2: the user decided (2026-12-16) that this rename runs in `solo` mode and
that `docs/team-holders` (team mode) merges after it. The plan keeps `solo` positions.

| Finding | Severity | Disposition | Change |
|---|---|---|---|
| F1 | high | Accepted | T5: `REDIS_DB` gets no default (required, like a secret); a test proves the start fails without it, and a test proves `redisClient` and `bullConnection` use `env.REDIS_DB`. ADR item 9 says DRP and Ticketing must use different indexes |
| F3 | high | Accepted | T0 runs `bunx prisma generate` first, prints host, port, and database of each URL before any write, and passes `env DATABASE_URL=<url>` to every `migrate deploy` and `migrate status`. It does not use `prisma-test-target.sh` (still `drp_test` until T5) |
| F4 | high | Accepted | T12 adds a `group` to each kept catalog leaf (`Log Aktivitas`, `Integrasi`). `sso-manifest.test.ts` validates the final JSON against the ERP manifest rules: `format`, `app`, key pattern, description and group length, no control characters, `level`, `depends_on` |
| F5 | medium | Accepted | N1 adds `apps/api/src/test/activity-log/permissions.test.ts:9`; T2 runs it. ADR diagram says `PERMISSIONS.ticketing` |
| F6 | medium | Accepted | N1 excludes historical literals: the decrypted token claim in `apps/api/src/test/lib/paseto.test.ts:24` and the old-key fixture of the T5 403 test. T2 runs `paseto.test.ts` |
| F9 | medium | Accepted | T5 checks the CI tuples with a `grep` of `sop-gate.yml` that lists user, database, port, and health check of both jobs, and runs `bun run test:setup` without `.env.test` against the fallback name |
| F10 | medium | Accepted | T5 adds a callback test that sends `SSO-LOGIN` and `TICKETING-SSO-LOGIN` on one host: the callback reads and deletes only `TICKETING-SSO-LOGIN` |
| F11 | medium | Accepted | T0 writes the Ticketing values into `.env` explicitly (`ERP_OIDC_CLIENT_ID=ticketing`, `REFRESH_COOKIE_NAME=TICKETING-REFRESH-TOKEN`, API callback). T5 updates `.env.example` to the same values and prints the effective config in its Verification |
| F12 | medium | Accepted | T12 moves to the `contract` track (owner ARC), so `packages/shared/**` has one track. Every track may append its own ledger rows; T0 writes `Environment per track` (the plan is `all` in `docs/team.md` → Path ownership) |
| F14 | medium | Accepted | T9 adds `apps/web/src/test/lib/public-assets.test.ts`: `manifest.json` `name` and `short_name`, and the channel prefix in `print-host.html` equals the `print-report` protocol |
| F16 | high | Accepted | The real `postman:push` never runs. T13 makes `sync-postman.ts` export its config check and push step, and adds `apps/api/scripts/sync-postman.test.ts` with a dummy key and a fake `fetch`: an empty UID and the old DRP UID are refused with zero network calls. `.env.example` UID hint updated |
| F18 | high | Accepted | QA scope excludes a live ERP login (non-goal; no ERP client yet). Every BB row uses evidence that runs without ERP (route tests with a PASETO session, UI tests with a mocked session). Sign-off only when every BB and WB row is PASS (`docs/qa/README.md`). T16 adds a row that opens each kept screen with a valid session |
| F24 | medium | Accepted | AC5 lists the real paths `/api/app/finished-goods`, `/warehouses`, `/outlets`, `/fg-grouping`. The test uses a token with the old read permission: before T4 the status is not 404 (fails first); after T4 it is 404. Control: `/api/app/activity-logs` answers 200 |
| F25 | medium | Accepted | AC1 scan has an explicit exception list (N5 plus this plan, ADR 0011, `docs/reviews/**`, `docs/plans/**`). `DRP_SCOPE_ROOT` (`scripts/__tests__/default-ports.test.ts:6`) is an active name: T2 renames it to `TICKETING_SCOPE_ROOT` |
| F26 | medium | Accepted | T12 generates the manifest twice to `/tmp` and compares the bytes with `cmp`; `sso-manifest.test.ts` asserts the committed file equals the builder output |
| F27 | medium | Accepted | T8 runs `bun run --cwd apps/web build` right after the deletion (it regenerates `routeTree.gen.ts`), checks the route tree diff, then runs the type check and tests |
| F28 | medium | Accepted | `Environment per track` records only database names, Redis indexes, and ports; for PASETO only "own key generated". No secret in the plan |
| F29 | low | Accepted | T9 edits the existing `apps/web/src/test/lib/brand.test.ts` (fallback expectation) and keeps its cases |

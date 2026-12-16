# Review: rename-drp-to-ticketing — PLAN r1 (combined DESIGN+PLAN)

Reviewed commit: `a78fe35` · Reviewer: Codex CLI 0.172.0, model `gpt-6.2-astra` (codex default), effort `high`, `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`) · Prompt: `/tmp/rename-drp-to-ticketing/plan-r1.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Rencana belum aman dieksekusi. Isolasi Redis dan database uji belum memenuhi jaminan ADR, manifest izin ERP belum memiliki pembuat, dan beberapa perintah verifikasi tidak menguji perubahan yang diklaim.

Findings:

- id: F1
  severity: high
  rule: ADR 0011 keputusan 3 dan 6
  path: `docs/architecture/0011-ticketing-foundation.md:72`
  evidence: ADR menjamin key Redis DRP tidak berlaku di Ticketing. T5 hanya mengganti prefiks BullMQ. Registry autentikasi memakai `integration:auth-registry:<gen>` dan menerima cache hit tanpa membaca database Ticketing. Cache sesi juga memakai `session:active:<id>`. Dengan indeks Redis bersama, kedua aplikasi membaca registry yang sama. Lihat `apps/api/src/lib/integration-auth-registry.ts:31`, `apps/api/src/modules/integration/auth/integration-auth.service.ts:24`, dan `apps/api/src/lib/session-cache.ts:26`.
  fix: Tetapkan instance atau indeks Redis khusus Ticketing, termasuk indeks uji tersendiri. Tetapkan kunci PASETO khusus Ticketing. Verifikasi isolasi registry integrasi, sesi, dan antrean.

- id: F2
  severity: high
  rule: ADR 0011 keputusan 4, flow §6.4
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:38`
  evidence: `assertTestEnvironment` menerima nama apa pun yang cocok dengan `/_test(?:$|_)/`. Pembatas `drp` hanya berlaku pada helper migrasi. Preload memanggil guard umum sebelum `deleteMany()` dan `flushdb()`. Mengganti regex helper migrasi saja masih mengizinkan reset terhadap `drp_test`. Lihat `apps/api/src/test/test-environment.ts:15`, `apps/api/src/test/preload.ts:14`, dan `apps/api/src/test/setup.ts:10`.
  fix: Terapkan pola nama Ticketing pada guard yang benar-benar dipanggil. Uji penolakan `drp_test`, database produk lain, database pengembangan, serta Redis bersama. Pertahankan kasus worktree dan CI.

- id: F3
  severity: high
  rule: flow §6.4
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:69`
  evidence: T4 menjalankan tes integrasi sebelum T5 menyiapkan database pada N2. Preload T4 langsung mereset tabel dan Redis. Database kosong juga belum memiliki tabel sampai baseline diterapkan. `apps/api/package.json:20` masih memilih `drp_test` saat `.env.test` tidak tersedia.
  fix: Siapkan dan verifikasi target sebelum baseline atau T4. Catat nama database dan indeks Redis, terapkan migrasi pada `ticketing_test`, lalu jalankan tes pertama.

- id: F4
  severity: high
  rule: ERP ADR 0006 butir 10–12
  path: `docs/architecture/0011-ticketing-foundation.md:69`
  evidence: ADR menyerahkan kebutuhan manifest kepada admin ERP. ERP menetapkan bahwa aplikasi satelit menghasilkan berkas dan admin mengunggahnya. T12 menghapus empat izin, tetapi tidak menghasilkan manifest empat izin yang dipertahankan. Lihat `../ERP-FLAMBOYAN/docs/architecture/0006-erp-oidc-provider.md:63` dan `:69`.
  fix: Beri satu task tanggung jawab menghasilkan manifest final. Verifikasi `app=ticketing`, empat key, level, dan dependensinya. Keluarkan `sso:ticketing:access` dari katalog karena ERP membuatnya sendiri.

- id: F5
  severity: high
  rule: H07, L148
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:89`
  evidence: Namespace aktual adalah `PERMISSIONS.drp`. `CATALOG` memakai properti `drp:`, sementara pemanggil memakai `.drp`. Penggantian persis N1 mengubah deklarasi tetapi melewatkan pemanggil. Tes juga mengharapkan `module: "drp"`, yang tidak terdeteksi typecheck. Lihat `packages/shared/src/rbac/permissions.ts:2`, `packages/shared/src/rbac/permissions.test.ts:21`, dan `apps/api/src/modules/application/activity-log/activity-log.route.ts:20`.
  fix: Selaraskan ADR, T2, dan N1 pada nama publik yang dipilih. Daftarkan deklarasi, akses properti, nilai `module`, serta seluruh assertion katalog dalam commit yang sama.

- id: F6
  severity: medium
  rule: L055, ADR 0011 keputusan 3
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:67`
  evidence: Tes scope membaca semua berkas di `apps`, `packages`, `scripts`, dan `.github`. `drp:` juga muncul pada assertion Redis di `apps/api/src/test/queues/job-schedule.test.ts:59`. Jika T2 menggantinya, tes antrean mengharapkan prefiks baru sebelum T5. Jika dilewati, tes scope T2 gagal. Markdown dan Postman untuk T13 juga ikut dipindai.
  fix: Batasi verifikasi T2 pada token kontrak dan berkas miliknya. Jalankan pemindaian menyeluruh setelah rename runtime dan dokumentasi. Pertahankan pemeriksaan `@erp/` serta uji bahwa pemindai tidak mencocokkan dirinya sendiri.

- id: F7
  severity: medium
  rule: flow §6.2 langkah 4
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:67`
  evidence: Typecheck web langsung menjalankan `tsc --noEmit`. Import `@drp/api/client` memperoleh tipe dari `apps/api/dist/rpc.d.ts`, yang merupakan hasil build. Checkout bersih belum memilikinya. Checkout lama dapat memakai deklarasi sebelum rename atau penghapusan route. Dependensi `^build` hanya dijalankan melalui Turbo. Lihat `apps/api/package.json:5`, `apps/web/src/lib/api-client.ts:2`, dan `turbo.json:4`.
  fix: Verifikasi T2 dan kontrak final melalui typecheck Turbo dengan filter baru. Pastikan Prisma client dan deklarasi API dibangun sebelum web memeriksanya.

- id: F8
  severity: medium
  rule: ADR 0011 keputusan 7
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:90`
  evidence: N1 menetapkan penggantian token nama dan “No hand edits beyond what the type check flags”. Daftar tersebut tidak mengubah `packageManager`. `check:bun` membandingkan runtime dengan pin yang tertulis. Runtime dan pin lama dapat cocok tanpa membuktikan `1.4.5`. Lihat `package.json:5` dan `scripts/check-bun-version.ts:12`.
  fix: Nyatakan perubahan `packageManager` menjadi `bun@1.4.5` di T2. Verifikasi versi runtime, pin, dan instalasi `--frozen-lockfile` dari lockfile hasil perubahan.

- id: F9
  severity: medium
  rule: feature-plan, Verification dan L102
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:70`
  evidence: Perintah T5 melewatkan assertion literal cookie di `apps/api/src/test/lib/env.defaults.test.ts:26`. Tes callback membandingkan `client_id` dengan konfigurasi yang sama, sehingga default lama juga bisa lulus. T5 juga mengubah setup dan job migrasi CI, tetapi tidak menjalankan `test:setup` atau `test:migration`. Job CI menjalankan keduanya pada target berbeda di `.github/workflows/sop-gate.yml:255` dan `:328`.
  fix: Tambahkan tes default literal untuk cookie, `APP_NAME`, dan client ID. Verifikasi setup lokal serta kombinasi user, database, dan port kedua job CI, termasuk port migrasi `55439`.

- id: F10
  severity: medium
  rule: ADR 0011 keputusan 3
  path: `docs/architecture/0011-ticketing-foundation.md:24`
  evidence: Rename hanya menetapkan nama refresh cookie. Cookie transaksi login masih `SSO-LOGIN`, dengan path `/api/auth/sso`. Dua satelit pada hostname yang sama dapat menimpa cookie walau port berbeda. Callback juga menghapus cookie itu. Lihat `apps/api/src/modules/auth/sso/sso.controller.ts:13`, `:18`, dan `:42`.
  fix: Pilih nama cookie transaksi khusus Ticketing atau dokumentasikan hostname terpisah sebagai syarat deployment. Verifikasi dua login bersamaan sampai callback dan penghapusan cookie masing-masing.

- id: F11
  severity: medium
  rule: ADR 0011 keputusan 2 dan 3
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:103`
  evidence: N6 hanya memeriksa redirect. Default callback di `apps/api/src/config/env.ts:53` menggunakan port `4001`, sedangkan `.env.example:43` dan `AGENTS.md:365` menetapkan port API `4000`. Nilai lama `ERP_OIDC_CLIENT_ID` dalam `.env` juga mengalahkan default baru dan menentukan audience JWT di `apps/api/src/modules/auth/sso/sso.shared.ts:52`.
  fix: Dokumentasikan konfigurasi efektif Ticketing untuk admin, termasuk callback, launch URL, dan back-channel logout. Verifikasi `client_id=ticketing` serta callback persis yang didaftarkan. Uji penolakan audience DRP.

- id: F12
  severity: medium
  rule: feature-plan, Ownership rules
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:110`
  evidence: T2 dan T9 menulis tes scope yang sama. T2 dan T5 menulis `apps/api/package.json`. T6 dan T10 harus menulis bukti di `docs/reviews/`, sementara tabel melarang BE dan FE menulis `docs/`. Eksekusi serial tidak menyelesaikan larangan kepemilikan tersebut.
  fix: Tetapkan satu track penulis untuk setiap berkas bersama. Beri BE dan FE izin eksplisit untuk berkas bukti masing-masing. Selaraskan tabel task, tabel ownership, dan ledger.

- id: F13
  severity: medium
  rule: flow §6.2
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:71`
  evidence: T12 menghapus kontrak dan izin setelah hand-off FE. T3 mencatat SHA T2, tetapi T12 tidak mencatat SHA pengganti. Akibatnya `Contract SHA` final menunjuk katalog delapan izin dan empat modul yang sudah dihapus. Flow §6.2 mewajibkan SHA baru setelah perubahan kontrak. Lihat `docs/ai-development-flow.md:334`.
  fix: Pertahankan urutan penghapusan konsumen lebih dahulu. Jadikan T12 penguncian ulang kontrak, rekam SHA final, lalu verifikasi kedua aplikasi sebelum hand-off records.

- id: F14
  severity: medium
  rule: ADR 0011 keputusan 3, L055
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:75`
  evidence: T9 terbatas pada `apps/web/src/`. Manifest publik masih memiliki `name` dan `short_name` bernilai `DRP`, dan aplikasi menautkannya. Key pembatas percobaan SSO juga masih `drp.sso.attempts`. Lihat `apps/web/public/manifest.json:2`, `apps/web/src/app/__root.tsx:42`, dan `apps/web/src/features/auth/auth.sso.ts:13`.
  fix: Tambahkan manifest dan key penyimpanan SSO ke T9 beserta pengujiannya. Selaraskan juga nama kanal `drp-print:` di `apps/web/public/print-host.html:34` dengan kontrak pada skill `print-report`.

- id: F15
  severity: medium
  rule: L102, L120
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:75`
  evidence: T9 menjanjikan bukti untuk tes scope dan sidebar, tetapi hanya menjalankan `test:logic` dan typecheck web. Tes scope berada di root `scripts/`. Assertion penyimpanan sidebar berada di `apps/web/src/test/layout/topbar.test.tsx:47`, yang dijalankan oleh `test:ui`. Assertion halaman hasil SSO juga berada di suite UI.
  fix: Cantumkan perintah Bun untuk tes scope root dan perintah `test:ui` untuk komponen terdampak. Pertahankan `test:logic` untuk fallback brand serta penyimpanan percobaan SSO.

- id: F16
  severity: high
  rule: feature-plan, missed callers
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:78`
  evidence: T13 mengganti nama koleksi Postman. `apps/api/scripts/sync-postman.ts:8` masih membuka nama lama, sehingga `postman:validate` gagal. Skrip yang sama memakai UID default salinan DRP untuk operasi `PUT` saat UID tidak disetel. Lihat `apps/api/scripts/sync-postman.ts:10` dan `:48`. UID tersebut identik dengan skrip di repo asal.
  fix: Ubah pembaca dan koleksi dalam satu task. Wajibkan UID koleksi Ticketing untuk operasi push. Verifikasi nama berkas dan penolakan UID kosong secara lokal tanpa mengirim koleksi.

- id: F17
  severity: medium
  rule: flow §5, L007
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:28`
  evidence: Discovery berakhir dengan satu kalimat cakupan QA. Tidak ada kriteria penerimaan teridentifikasi, kasus negatif, atau catatan Ready. Untuk perubahan platform, `.agents/skills/feature-discovery/SKILL.md:29` memindahkan bagian tersebut ke rencana. Instruksi melewati dokumen modul sudah dipenuhi oleh penggunaan ADR.
  fix: Catat Ready atau pengecualian yang memang diberikan pengguna. Petakan keputusan ADR ke kriteria dan task verifikasi, termasuk isolasi, izin lama yang ditolak, dan perilaku modul yang dipertahankan.

- id: F18
  severity: medium
  rule: flow §7, QA sign-off
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:81`
  evidence: T16 mengharapkan 404 tanpa menjelaskan sesi. Middleware `/api/app` memeriksa bearer token terlebih dahulu, sehingga permintaan anonim mendapat 401. T16 juga membolehkan kasus yang belum dijalankan berstatus `PENDING (user black box sign-off)`. `docs/qa/README.md:61` hanya mengizinkan status itu ketika seluruh kasus sudah PASS dan tinggal tanda tangan.
  fix: Uji route lama dengan sesi sah dan route kontrol yang masih tersedia. Tandai kasus ERP yang belum dapat dijalankan sebagai terblokir. Tunggu bukti sebelum meminta tanda tangan.

- id: F19
  severity: medium
  rule: flow §7, L013
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:82`
  evidence: T17 hanya meminta satu CODE review `APPROVED`. Tier Full mensyaratkan review per track dan review cabang gabungan. T14 juga mengubah skill sebelum sesi yang sama menjalankan QA dan `branch-finish`. `AGENTS.md:381` mengharuskan sesi baru sebelum memakai teks yang diubah.
  fix: Tetapkan titik review BE, FE, dan cabang beserta SHA masing-masing. Setelah commit T14, serahkan QA dan verifikasi akhir kepada sesi baru yang memuat skill hasil rename.

- id: F20
  severity: low
  rule: discovery §5, L055
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:35`
  evidence: Discovery melaporkan 19 berkas untuk `@drp/shared`. Pencarian literal pada baseline `e0478a1` menemukan 112 berkas terlacak di `apps` dan `packages` saja. Pemakainya mencakup pemeriksa konvensi, bukan hanya import aplikasi. Contohnya `apps/web/scripts/conventions/f005-no-schema-mirror.ts:11`.
  fix: Catat revisi, perintah, dan cakupan hitungan. Bedakan import, matcher pemeriksa konvensi, fixture, dan dokumentasi. Tetapkan pemilik tiap kelompok.

- id: F21
  severity: low
  rule: ADR 0011 keputusan 8
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:100`
  evidence: N5 menyatakan setiap hit lain harus diganti. Nama migrasi terapan `20261117090000_drp_baseline` juga mengandung `drp`. Tes migrasi memeriksa nama itu secara eksplisit di `apps/api/src/test/migration/drp-baseline.test.ts:24`. Mengganti nama folder mengubah identitas migrasi meskipun SQL tetap sama.
  fix: Tambahkan identitas migrasi baseline dan referensi historisnya sebagai pengecualian eksplisit. Verifikasi bahwa folder serta SQL migrasi tetap cocok dengan baseline.

- id: F22
  severity: low
  rule: ADR 0011, scope
  path: `docs/architecture/0011-ticketing-foundation.md:3`
  evidence: ADR menyatakan hanya bagian penamaan ADR 0007 yang diganti. ADR 0007 juga menyatakan setiap izin baru memerlukan perubahan kode dan rilis ERP pada `docs/architecture/0007-drp-foundation.md:55`. ADR 0011 menyatakan sebaliknya pada baris 70. ERP ADR 0006 butir 10–13 mendukung model manifest.
  fix: Nyatakan bahwa ADR 0011 juga menggantikan keputusan lama tentang distribusi katalog izin. Pertahankan ADR 0007 sebagai arsip dan selaraskan ringkasan indeks.

- id: F23
  severity: low
  rule: AGENTS.md pedoman 6
  path: `docs/plans/2026-12-16-rename-drp-to-ticketing.md:74`
  evidence: T8 mengizinkan penghapusan `period-month-options.ts` bila tidak ada pemanggil tersisa. Pada commit yang ditinjau, pencarian simbol dan path sudah tidak menemukan pemanggil. Sebaliknya, pemanggil `detail-page.ts` dan `list-page.ts` berada pada fitur atau tes yang dihapus T8.
  fix: Bedakan kode yang sudah tidak terpakai sebelum perubahan dari helper yang kehilangan pemanggil akibat T8. Nyatakan keputusan per berkas.

Coverage: Saya membaca `AGENTS.md`, `CLAUDE.md`, `docs/product-context.md`, ADR 0011, baris indeksnya, seluruh rencana T1–T19, dan ketujuh berkas sumber wajib pada `a78fe35`. Saya memeriksa flow §2, §5, §6, §7, serta Task rules, Ownership rules, dan Checklist `feature-plan`. Pemeriksaan silang mencakup pemanggil RBAC, konfigurasi SSO, Redis, preload tes, Prisma, CI, Turbo, Vitest, Postman, aset web, dan aturan QA. Saya juga mencocokkan model katalog dan pin Bun dengan checkout lokal ERP-FLAMBOYAN. Semua baris task memiliki kolom `REQUIRED SKILL` dan `Verification`.

Limitations: Review ini bersifat statis. Sesuai instruksi, saya tidak menjalankan tes, gate, build, atau login ERP, dan tidak mengubah berkas. Saya membaca mode tim dari referensi lokal `origin/main` karena `team:whoami` menjalankan `git fetch`. Konfigurasi deployment aktif, registrasi client ERP, dan hasil verifikasi runtime belum dibuktikan.
## Dispositions (author)

| Finding | Severity | Disposition | Change |
|---|---|---|---|
| F1 | high | Accepted | ADR 0011 item 9: Ticketing uses its own Redis database index (development and test) and its own `PASETO_LOCAL_KEY`; BullMQ forbids an ioredis `keyPrefix`, so isolation is by index. T5 sets the `.env.example` defaults and AGENTS.md local setup; AC4 verifies |
| F2 | high | Accepted | T5 narrows `assertTestEnvironment` itself to `ticketing…_test` names; failing tests first reject `drp_test` and a non-Ticketing `_test` name |
| F3 | high | Accepted | New T0 (environment, BE): create `ticketing`, `ticketing_test`, `.env`, `.env.test` with own `REDIS_DB`, migrate both, record them before T2. Asks the user before `createdb`. `test:setup` fallback moves to T5 |
| F4 | high | Accepted | T12 adds a manifest builder in `packages/shared` (from the catalog, levels, and dependencies) and the generated file `docs/integration/ticketing-permissions.json` (`format: 1`, `app: "ticketing"`, no `sso:ticketing:access`). ADR 0011 now says Ticketing produces the file |
| F5 | high | Accepted | N1 lists the real tokens: catalog group `drp` → `ticketing`, property access `PERMISSIONS.drp` → `PERMISSIONS.ticketing`, `module: "drp"` assertions, key strings `drp:` |
| F6 | medium | Accepted | T2 scope test checks only `@drp/` imports and `drp:` permission keys in source files (`.ts`, `.tsx`, `package.json`); the full-repo `drp` scan moves to T15 as AC1 |
| F7 | medium | Accepted | Type checks run through Turbo (`bun run typecheck`, `^build` first) |
| F8 | medium | Accepted | T2 sets `packageManager` to `bun@1.4.5` explicitly; Verification adds `bun install --frozen-lockfile` after the lockfile update |
| F9 | medium | Accepted | T5 adds literal default assertions for `APP_NAME`, `REFRESH_COOKIE_NAME`, `ERP_OIDC_CLIENT_ID`, the login cookie, and the redirect URIs; runs `test:setup` and `test:migration`; CI env values checked by `bun run check:workflow` |
| F10 | medium | Accepted | ADR item 3 and T5: login cookie `SSO-LOGIN` → `TICKETING-SSO-LOGIN` |
| F11 | medium | Accepted | T5 fixes the default `ERP_OIDC_REDIRECT_URI` to the API origin (`:4000`) with a test. T13 writes the ERP admin configuration (client code, redirect, post-logout, launch URL, back-channel URL) in `docs/modules/auth/flow.md` → Configuration |
| F12 | medium | Accepted | One writer per file: T2 owns `scripts/__tests__/ticketing-scope.test.ts` and drops its brand assertion; T9 adds a web brand test (`apps/web/src/test/lib/brand.test.ts`). T2 owns `apps/api/package.json` including the `test:setup` fallback name; T0 edits no tracked file. The full-repo `drp` scan is a `git grep` command in T15, not a test file. Each track writes only its own security evidence file in `docs/reviews/` |
| F13 | medium | Accepted | T12 is a contract re-lock; its commit is the final Contract SHA, recorded in `Execution Context` |
| F14 | medium | Accepted | T9 adds `apps/web/public/manifest.json`, `drp.sso.attempts`, and `drp-print:` (with `apps/web/public/print-host.html` and its web callers); T14 updates the `print-report` skill |
| F15 | medium | Accepted | T9 Verification names `bun run --cwd apps/web test:ui` for `topbar.test.tsx` and the SSO screens, `test:logic` for brand and SSO storage |
| F16 | high | Accepted | T13 renames the collection and `apps/api/scripts/sync-postman.ts` together, removes the DRP default UID, and makes push require `POSTMAN_COLLECTION_UID`. Verification: `postman:validate`; push without UID fails locally before any network call |
| F17 | medium | Accepted | New `## Acceptance criteria` (AC1–AC10) mapped to tasks; the Ready exception is recorded as the user instruction of 2026-12-16 |
| F18 | medium | Accepted | T16: removed routes are checked with a valid session (route tests with a PASETO token, 404) and anonymous (401); rows that need an ERP login are `BLOCKED (ERP client not registered)`, not PENDING; sign-off waits for evidence |
| F19 | medium | Accepted | CODE review per track (be after T6, fe after T10) and one branch review after T15. T14 (skills) is the last code-adjacent commit; QA (T16–T19) and `branch-finish` run in a new session |
| F20 | low | Accepted | Discovery counts now name the command and the revision, and split imports, convention matchers, fixtures, and docs |
| F21 | low | Accepted | N5 lists the migration `20261117090000_drp_baseline` and `drp-baseline.test.ts` as historical identity; never renamed |
| F22 | low | Accepted | ADR 0011 also supersedes the 0007 statement that a new key needs an ERP release |
| F23 | low | Accepted | Per file: `period-month-options.ts` had no caller before this change (mention, keep); `lib/list-page.ts` and `lib/detail-page.ts` lose their callers in T8 but stay as the list and detail primitives for the ticket screens (ADR item 6) |

Candidate lessons: plan tokens were written from memory instead of the source (`PERMISSIONS.DRP` vs `PERMISSIONS.drp`); write the lesson with the T2 commit if the cause is confirmed.

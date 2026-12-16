# Review: rename-drp-to-ticketing — PLAN r3 (delta)

Reviewed commit: `979f758` (delta `b75669c..979f758`) · Reviewer: AGY CLI 1.5.28, model `gemini-4-neon-high`, effort `high`, `agy --mode plan --sandbox` (user choice 2026-12-16: Codex quota exhausted; two Codex attempts failed with "usage limit", logs `/tmp/rename-drp-to-ticketing/plan-r3.failed-quota.log` and `plan-r3.out.md.log`; not counted as rounds)
Author: Claude Code (`claude-opus-5-5`) · Prompt: `/tmp/rename-drp-to-ticketing/plan-r3-agy.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Delta r3 telah memperbaiki 12 dari 18 temuan r2, tetapi menyisakan 2 temuan high dan 4 temuan medium yang akan menggagalkan CI, pemindaian scope, atau gerbang QA. Secara khusus, penghapusan default `REDIS_DB` mematahkan kedua job CI di `sop-gate.yml`, baris QA pada tabel `## Per position` masih mengizinkan `PASS` bersama baris `BLOCKED`, dan pemindaian scope/grep serta kepemilikan `apps/api/.env.example` belum konsisten.

Findings:
- id: F1
  severity: high
  rule: ADR 0011 keputusan 9, L121, feature-plan Verification
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:94
  evidence: T5 menghapus nilai default `REDIS_DB` pada `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/config/env.ts:37` sehingga startup gagal tanpa `REDIS_DB`. Namun kedua job CI tidak menyetel `REDIS_DB`: `backend-integration` (`/Users/mandalika/Documents/Mandalika/ticketing/.github/workflows/sop-gate.yml:207-212`) dan `backend-migration` (`:291-294`), padahal `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/migration/drp-baseline.test.ts:5` mengimpor `env` dari `../../config/env.js`. T5 hanya menugaskan perubahan user/database/health check pada `sop-gate.yml` dan `grep` verifikasinya tidak memeriksa `REDIS_DB`. Selain itu, `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/test-environment.ts:70,79` masih jatuh kembali ke `"0"` bila `REDIS_DB` kosong dan `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/test-environment.test.ts:23-27` masih menguji default `0` tersebut.
  fix: Tambahkan `REDIS_DB` eksplisit pada env job `backend-integration` dan `backend-migration` di `.github/workflows/sop-gate.yml`, sertakan `-e REDIS_DB` pada `grep` verifikasi T5, serta sesuaikan fallback `?? "0"` di `test-environment.ts` dan test-nya dengan aturan `REDIS_DB` wajib (L121).

- id: F2
  severity: high
  rule: flow §7, docs/qa/README.md:60
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:79
  evidence: r2 F18 belum tuntas. Walaupun T16 (`:105`), T19 (`:108`), dan N6 (`:132-133`) sudah mengecualikan login ERP langsung dan mewajibkan semua baris BB/WB `PASS`, baris 79 pada tabel `## Per position` masih menulis `QA report PASS (every runnable row PASS; ERP rows BLOCKED with reason), no open high or medium finding, sign-off`. Ini bertentangan langsung dengan T16, T19, N6, dan `/Users/mandalika/Documents/Mandalika/ticketing/docs/qa/README.md:60`.
  fix: Ubah kolom `Done when` posisi `QA` pada baris 79 menjadi `QA report PASS (every BB and WB row PASS; live ERP login is out of scope), no open high or medium finding, sign-off`.

- id: F3
  severity: medium
  rule: L055, AC1–AC3, feature-plan Ownership rules
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:114-119
  evidence: r2 F6 belum tuntas. N1 mengecualikan literal historis pada `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/lib/paseto.test.ts:24` (`perms: ["drp:activity-log:read"]`) dan fixture izin lama untuk test 403 di T5 dari skrip penggantian, tetapi baris 118–119 menyatakan `The scope test checks only .ts, .tsx, and package.json files for @drp/ and "drp:; it keeps the @erp/ check and its self-match guard.` tanpa mengecualikan kedua fixture tersebut di dalam `scripts/__tests__/ticketing-scope.test.ts`. Akibatnya, `ticketing-scope.test.ts` akan gagal pada `paseto.test.ts:24` di T2 dan gagal lagi pada fixture 403 T5 di T14/CI (T5 tidak memiliki hak menulis `ticketing-scope.test.ts`). Selain itu, frasa "the old read key" di AC5 (`:61`) dan T4 (`:93`) ambigu antara `"drp:*"` dan `"ticketing:<removed>:read"` (ditambah `ticketing:activity-log:read` agar rute kontrol menjawab 200).
  fix: Tetapkan allowlist eksplisit di `scripts/__tests__/ticketing-scope.test.ts` pada T2 untuk `apps/api/src/test/lib/paseto.test.ts` dan file test 403 T5 yang dinamai eksplisit (atau bangun fixture 403 dengan guard serupa self-match). Perjelas di AC5/T4 bahwa token memakai kunci `ticketing:<module>:read` modul yang dihapus plus `ticketing:activity-log:read` (bukan `"drp:`).

- id: F4
  severity: medium
  rule: L102, feature-plan Verification
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:91,94
  evidence: r2 F9 belum tuntas. Pertama, di T5 (`:94`), `grep -n -e POSTGRES_USER -e POSTGRES_DB -e DATABASE_URL -e pg_isready .github/workflows/sop-gate.yml` masih berada di bawah klausa `From apps/api:`, padahal berkas workflow berada di direktori root. Kedua, `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/package.json:20` memuat fallback `DATABASE_URL="postgresql://drp@localhost:5432/drp_test?schema=public"` yang berisi user `drp` sekaligus database `drp_test`, sedangkan T2 (`:91`) hanya menyebut `test:setup fallback ticketing_test`. Jika user tetap `drp`, job CI `backend-integration` (`POSTGRES_USER: ticketing`, tanpa `.env.test`) gagal saat `bun run test:setup` dan T15 `git grep -i drp` akan mengenainya. Menjalankan `bun run test:setup` tanpa `.env.test` secara lokal di T5 juga akan gagal bila role Postgres lokal `ticketing` tidak dibuat di T0 karena skrip menimpa `DATABASE_URL` yang sudah diekspor.
  fix: Di T2, ubah seluruh URL fallback di `apps/api/package.json:20` menjadi user `ticketing` dan database `ticketing_test` dengan menghormati env yang sudah disetel (`DATABASE_URL="${DATABASE_URL:-postgresql://ticketing@localhost:5432/ticketing_test?schema=public}"`). Di T5 Verification, pisahkan klausa `From repo root:` untuk perintah `grep .github/workflows/sop-gate.yml`, dan verifikasi fallback tanpa `.env.test` dengan target/role lokal yang terverifikasi.

- id: F5
  severity: medium
  rule: feature-plan Ownership rules
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:94,102,141-151
  evidence: Regresi pada delta r3 terhadap r2 F12. T13 (track `docs`, `:102`) menambahkan `apps/api/.env.example (UID hint)`, padahal `apps/api/.env.example` sudah dimiliki dan diedit oleh T4 dan T5 (track `be`, `:93-94`). Baris 149–150 secara eksplisit mencatat dua track menulis berkas yang sama (`be: T4, then T5; T13 changes only the Postman UID hint after T7`), yang melanggar `/Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/feature-plan/SKILL.md:201,222` (`Two tracks never share a file` / `No two tracks list the same path`). Selain itu, kolom `Must not write` pada baris 141–143 masih melarang `contract`, `be`, dan `fe` menulis `other docs/` tanpa mencantumkan baris ledger / `Environment per track` di `May write`, sehingga tidak selaras dengan prosa pada baris 151.
  fix: Pindahkan pembaruan komentar `POSTMAN_COLLECTION_UID` pada `apps/api/.env.example` ke T5 (`be`, yang sudah mengubah berkas tersebut) sehingga `apps/api/.env.example` hanya dimiliki satu track. Tambahkan `the plan's ledger` (dan `Environment per track` pada `be`) ke kolom `May write` untuk track `contract`, `be`, dan `fe`.

- id: F6
  severity: medium
  rule: AC1, ADR 0011 keputusan 8, feature-plan Verification
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:57,104
  evidence: r2 F25 belum tuntas. AC1 (`:57`) dan T15 (`:104`) mewajibkan `git grep -n -i drp -- . ':!docs/reviews' ':!docs/plans' ':!docs/architecture/000*' ':!docs/architecture/0011-ticketing-foundation.md' ':!docs/lessons/README.md' ':!apps/api/prisma/migrations/20261117090000_drp_baseline' ':!apps/api/src/test/migration/drp-baseline.test.ts'` hanya mengeluarkan literal historis N1 (`paseto.test.ts:24` dan fixture 403 T5). Kenyataannya, perintah tersebut tetap akan menghasilkan banyak kecocokan wajib di luar daftar pengecualian: (1) test negatif rencana sendiri pada `scripts/__tests__/ticketing-scope.test.ts` (T2: `@drp/`, `"drp:`), `apps/api/src/test/test-environment.test.ts` (T5: menolak `drp_test`), test SSO `apps/api/src/test/auth/**` (T5: menolak audience `drp`), dan `apps/api/scripts/sync-postman.test.ts` (T13: menolak UID DRP lama); (2) teks asal-usul dan tautan historis N5 pada `/Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/README.md:12-21`, `/Users/mandalika/Documents/Mandalika/ticketing/docs/product-context.md:110`, `/Users/mandalika/Documents/Mandalika/ticketing/AGENTS.md:17`, dan `/Users/mandalika/Documents/Mandalika/ticketing/docs/modules/auth/README.md:3,9,11`.
  fix: Perinci kategori pengecualian AC1/T15 agar deterministik: (a) path historis N5 (termasuk baris ADR historis di `docs/architecture/README.md`), (b) semua berkas fixture test negatif yang disyaratkan rencana (`paseto.test.ts:24`, `ticketing-scope.test.ts`, `test-environment.test.ts`, test 403 & audience `drp` T5, `sync-postman.test.ts`), dan (c) frasa asal-usul N5 (`DRP foundation`, `copied from DRP`, tautan ADR 0007 / plan 2026-11-17).

- id: F7
  severity: low
  rule: L120, feature-plan Verification
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:102
  evidence: T13 menambahkan `apps/api/scripts/sync-postman.test.ts`, tetapi kolom `Verification` tidak mencantumkan perintah untuk menjalankannya. `test:scripts` di `/Users/mandalika/Documents/Mandalika/ticketing/package.json:39` hanya memindai `scripts/__tests__ ./.agents/skills`, sementara menjalankan `bun test` dari `apps/api` tanpa `ARCH_ONLY=1` akan memuat `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/bunfig.toml:2` (`./src/test/preload.ts`) yang mereset database dan Redis. Di luar itu, `/Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/0011-ticketing-foundation.md:53-54` menempatkan keputusan `group` katalog izin (`Log Aktivitas`, `Integrasi`) pada butir 9 (`Isolation from DRP on one host`) alih-alih butir 2 (`Permission keys`).
  fix: Cantumkan perintah eksplisit untuk menjalankan `sync-postman.test.ts` pada T13 Verification (mis. `bun test apps/api/scripts/sync-postman.test.ts` dari root atau `NODE_ENV=test ARCH_ONLY=1 bun test scripts/sync-postman.test.ts` dari `apps/api`), dan pindahkan kalimat `group` katalog di ADR 0011 dari butir 9 ke butir 2.

Coverage: Saya memeriksa r2 record (`docs/reviews/2026-12-16-rename-drp-to-ticketing-plan-r2.md`), r1 record (`docs/reviews/2026-12-16-rename-drp-to-ticketing-plan-r1.md`), delta r3 (`/tmp/rename-drp-to-ticketing/plan-r3.delta.diff`), seluruh ADR 0011 (`docs/architecture/0011-ticketing-foundation.md`), seluruh rencana (`docs/plans/2026-12-16-rename-drp-to-ticketing.md`), `AGENTS.md`, `feature-plan/SKILL.md`, dan berkas sumber terkait (`apps/api/src/config/{env,redis,queue}.ts`, `.github/workflows/sop-gate.yml`, `apps/api/package.json`, `apps/api/bunfig.toml`, `apps/api/prisma.config.ts`, `apps/api/scripts/{prisma-test-target.sh,sync-postman.ts}`, `apps/api/.env.example`, `apps/api/src/test/{test-environment.ts,test-environment.test.ts,preload.ts,setup.ts}`, `apps/api/src/test/migration/drp-baseline.test.ts`, `apps/api/src/test/activity-log/permissions.test.ts`, `apps/api/src/test/lib/{env.defaults,paseto,logger}.test.ts`, `apps/api/src/test/queues/job-schedule.test.ts`, `apps/api/src/test/auth/sso/{helpers,fake-provider}.ts`, `apps/api/src/modules/auth/sso/sso.controller.ts`, `apps/api/src/modules/application/{app.routes,warehouse/warehouse.route,activity-log/activity-log.route,finished-goods/finished-goods.route,outlet/outlet.route,fg-grouping/fg-grouping.route}.ts`, `packages/shared/src/rbac/{permissions,permission-levels,permission-dependencies,permissions.test}.ts`, `scripts/__tests__/{drp-scope,default-ports}.test.ts`, `apps/web/{package.json,vitest.logic.config.ts,public/manifest.json,public/print-host.html,src/lib/brand.ts,src/test/lib/brand.test.ts}`, `docs/qa/README.md`, `docs/architecture/README.md`, `docs/product-context.md`, `docs/modules/auth/{README,flow}.md`, dan `.agents/skills/print-report/references/frontend.md`). Status temuan r2: **fixed** — F3, F4, F5, F10, F11, F14, F16 (catatan perintah test pada F7 low), F24, F26, F27, F28, F29; **not fixed** — F1 (r3 F1), F6 (r3 F3), F9 (r3 F4), F12 (r3 F5), F18 (r3 F2), F25 (r3 F6).
Limitations: Review ini statis hanya dengan pembacaan berkas pada commit `979f758` sesuai instruksi; saya tidak menjalankan perintah shell, Git, grep, build, tes, migrasi, atau gate. Saya tidak memverifikasi seluruh daftar file di `apps/api/src/test/auth/` selain `sso/helpers.ts` dan `sso/fake-provider.ts` karena tidak ada alat pencarian direktori tanpa shell.

## Dispositions (author)

| Finding | Severity | Disposition | Change |
|---|---|---|---|
| F1 | high | Accepted | T5: explicit `REDIS_DB` in both API jobs of `sop-gate.yml`; the T5 grep includes `REDIS_DB`; `test-environment.ts` and its test lose the `"0"` fallback. ADR item 9 says CI sets it |
| F2 | high | Accepted | `## Per position` QA row: every BB and WB row PASS; live ERP login out of scope |
| F3 | medium | Accepted | N1: the scope test allowlist names `paseto.test.ts` and the new `legacy-permission.test.ts` only. AC5 and T4 name the token keys: `ticketing:<module>:read` (after T2) and `ticketing:activity-log:read` |
| F4 | medium | Accepted in part | T2 renames the fallback URL user and database to `ticketing` / `ticketing_test` (names only; no new `${DATABASE_URL:-…}` behavior, which would change the L091 target rule). T5 runs the CI grep from the repo root. The fallback path without `.env.test` is verified in CI, because a local `ticketing` role is not assumed |
| F5 | medium | Accepted | The Postman UID hint in `apps/api/.env.example` moves to T5 (be); T13 no longer writes that file. Each track's `May write` names its ledger rows; `be` also `Environment per track` |
| F6 | medium | Accepted | New N8: the AC1 scan with (a) history paths, (b) the named negative fixtures (including the new `legacy-permission.test.ts` and `legacy-audience.test.ts`), and (c) the origin phrases; its output is empty |
| F7 | low | Accepted | T13 runs `NODE_ENV=test ARCH_ONLY=1 bun test scripts/sync-postman.test.ts` from `apps/api`. ADR: the `group` sentence moves to item 2 |

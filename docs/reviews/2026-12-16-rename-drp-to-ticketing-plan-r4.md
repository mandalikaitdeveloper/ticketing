# Review: rename-drp-to-ticketing — PLAN r4 (delta)

Reviewed commit: `4b218be` (delta `979f758..4b218be`) · Reviewer: AGY CLI 1.5.28, model `gemini-4-neon-high`, effort `high`, `agy --mode plan --sandbox`
Author: Claude Code (`claude-opus-5-5`) · Prompt: `/tmp/rename-drp-to-ticketing/plan-r4-agy.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Delta r4 telah memperbaiki temuan r3 F1, F2, F3, F4 (disposisi sebagian dapat diterima tanpa menyisakan cacat high/medium), F5, dan F7, tetapi menyisakan 2 temuan medium dan 1 temuan low. Pemindaian AC1 baru (N8) masih gagal pada `docs/architecture/0010-react-table-v9.md` dan `docs/architecture/README.md`, dan penamaan berkas test baru T5 (`legacy-permission.test.ts`) tidak disertakan pada perintah `bun test` di kolom Verification T5.

Findings:
- id: F1
  severity: medium
  rule: AC3, L120, feature-plan Verification
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:94
  evidence: Regresi pada delta r4. Kolom `Files` T5 sekarang menamai berkas test 403 izin lama secara eksplisit di `apps/api/src/test/activity-log/legacy-permission.test.ts` (sebelumnya hanya "a 403 test for a `drp:` key"), dan kolom `Verification` menuntut `a token with drp:activity-log:read gets 403`. Namun perintah test T5 di baris 94 (`From apps/api: NODE_ENV=test bun test --serial --timeout 60000 src/test/auth src/test/middleware src/test/queues src/test/lib src/test/test-environment.test.ts`) tidak mencantumkan `src/test/activity-log/legacy-permission.test.ts` maupun `src/test/activity-log`, sehingga test AC3 tersebut tidak dijalankan oleh Verification T5.
  fix: Tambahkan `src/test/activity-log/legacy-permission.test.ts` (atau `src/test/activity-log`) ke daftar path pada perintah `bun test` di Verification T5.

- id: F2
  severity: medium
  rule: AC1, ADR 0011 item 8, feature-plan Verification
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:136-146
  evidence: r3 F6 belum tuntas. N8 (`:136-146`) mewajibkan keluaran perintah `git grep -n -i drp` kosong setelah pengecualian (a), (b), dan filter frasa (c). Dua berkas historis yang dipertahankan oleh ADR 0011 item 8 (`ADRs 0001–0010`) dan N5 masih lolos ke keluaran non-kosong: (1) pathspec `docs/architecture/000*` di N8(a) (`:137`) tidak mencocokkan `/Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/0010-react-table-v9.md`, yang memuat `DRP` di `:23` (`No DRP environment is deployed (plan Q1).`) dan `:73` (`DRP is left-to-right only.`); (2) `/Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/README.md` tidak masuk N8(a)/(b), padahal baris indeks ADR historis `:12` (`@drp/shared`), `:15` (`` `DRP` ``), dan `:19` (`` `drp` `` dan `DRP`) tidak cocok dengan frasa mana pun di N8(c) (`DRP foundation`, `copied from DRP`, `drp-mwsh`, `0007-drp-foundation`, `2026-11-17-drp-foundation`). Akibatnya pemindaian N8 di T15 akan gagal kecuali T13 mengubah judul/ringkasan historis ADR 0001/0004/0009 yang dilarang ADR 0011 item 8.
  fix: Tambahkan `docs/architecture/0010-react-table-v9.md` ke N8(a), serta kecualikan baris historis `docs/architecture/README.md` (baik dengan menambahkan `docs/architecture/README.md` ke N8(a) sambil memeriksa baris 0011 di T13, atau menambahkan pola tautan ADR historis `0001-stack.md|0004-brand-per-deployment.md|0009-bullmq-v6.md` ke N8(c)).

- id: F3
  severity: low
  rule: L077
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:197
  evidence: Baris ledger `review PLAN r3` (`:197`) menulis `7 findings (2 high), all accepted`, padahal tabel disposisi pada `/Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-16-rename-drp-to-ticketing-plan-r3.md:71` mencatat F4 sebagai `Accepted in part`. Selain itu, urutan catatan menempatkan `N8` (`:136`) sebelum `N7` (`:147`).
  fix: Ubah teks ledger baris 197 menjadi `7 findings (2 high), 6 accepted, 1 accepted in part` dan pindahkan `N8` setelah `N7`.

Coverage: Saya memeriksa delta r4 (`/tmp/rename-drp-to-ticketing/plan-r4.delta.diff`), catatan dan disposisi r3 (`docs/reviews/2026-12-16-rename-drp-to-ticketing-plan-r3.md`), seluruh ADR 0011 (`docs/architecture/0011-ticketing-foundation.md`), seluruh rencana (`docs/plans/2026-12-16-rename-drp-to-ticketing.md`), serta berkas sumber terkait klaim delta (`apps/api/package.json`, `apps/api/scripts/prisma-test-target.sh`, `apps/api/scripts/sync-postman.ts`, `apps/api/.env.example`, `apps/api/src/test/{test-environment.ts,test-environment.test.ts,preload.ts}`, `apps/api/src/test/migration/drp-baseline.test.ts`, `apps/api/src/test/lib/paseto.test.ts`, `apps/api/src/test/activity-log/permissions.test.ts`, `.github/workflows/sop-gate.yml`, `scripts/__tests__/drp-scope.test.ts`, `docs/lessons/README.md`, `docs/architecture/{README.md,0010-react-table-v9.md}`, `docs/modules/{README.md,auth/README.md}`, `docs/product-context.md`, `docs/prd/README.md`, `CLAUDE.md`). Status temuan r3:
- F1 (high): **fixed** (eksplisit `REDIS_DB` di kedua job API `sop-gate.yml`, `-e REDIS_DB` di grep T5, penghapusan fallback `"0"` di `test-environment.ts` dan test-nya, serta catatan CI di ADR item 9).
- F2 (high): **fixed** (baris QA di `## Per position` selaras dengan T16, T19, N6, dan `docs/qa/README.md:60`).
- F3 (medium): **fixed** (allowlist N1 menamai `paseto.test.ts` dan `legacy-permission.test.ts`; AC5 dan T4 menjelaskan kunci `ticketing:<module>:read` + `ticketing:activity-log:read`), namun penamaan `legacy-permission.test.ts` memunculkan regresi r4 F1 pada perintah test T5.
- F4 (medium, accepted in part): **fixed** (URL fallback `apps/api/package.json:20` mengganti user `ticketing` dan DB `ticketing_test`; grep `sop-gate.yml` dipindah ke `From the repo root:`). Bagian yang tidak diambil (mempertahankan string fallback tetap tanpa `${DATABASE_URL:-...}` dan menguji jalur tanpa `.env.test` di CI) tidak meninggalkan cacat high atau medium karena CI `backend-integration` memakai `POSTGRES_USER: ticketing` / `POSTGRES_DB: ticketing_test` tanpa `.env.test`, `backend-migration` memanggil `prisma migrate deploy` langsung, dan lokal memakai `.env.test` melalui `prisma-test-target.sh`.
- F5 (medium): **fixed** (komentar `POSTMAN_COLLECTION_UID` di `apps/api/.env.example` dipindah ke T5/track `be`; kolom `May write` track `contract`, `be`, `fe` mencantumkan baris ledger dan `Environment per track`).
- F6 (medium): **not fixed** sepenuhnya (lihat r4 F2: N8 melewatkan `docs/architecture/0010-react-table-v9.md` dan `docs/architecture/README.md:12,15,19`).
- F7 (low): **fixed** (T13 menjalankan `NODE_ENV=test ARCH_ONLY=1 bun test scripts/sync-postman.test.ts` dari `apps/api`; kalimat `group` di ADR 0011 dipindah ke item 2).

Limitations: Review ini statis hanya dengan pembacaan berkas pada commit `4b218be` tanpa menjalankan perintah shell, `git grep`, build, atau test. Saya tidak dapat memindai seluruh repositori untuk kemungkinan kecocokan `drp` lain di luar berkas yang saya baca secara langsung, sehingga kecukupan daftar N8(a)-(c) di luar berkas yang diverifikasi di atas baru akan teruji penuh saat `git grep` dijalankan pada T15.

## Dispositions (author)

| Finding | Severity | Disposition | Change |
|---|---|---|---|
| F1 | medium | Accepted | T5 Verification adds `src/test/activity-log` (runs `legacy-permission.test.ts`) |
| F2 | medium | Accepted | N8 (a) excludes `docs/architecture/0*` (ADRs 0001–0011) and `docs/architecture/README.md` (the ADR index) |
| F3 | low | Accepted | Ledger row r3 says "6 accepted, 1 accepted in part"; N8 follows N7 |

# PLAN review r1 — remove the integration API

Reviewed commit: bfc80dc9 · Reviewer: codex:gpt-6-luna, effort medium (roster 2026-12-21) · Author: claude:claude-opus-5-5

```text
Verdict: REVISE  
Summary: **[Certain]** Plan ini belum menutup verifikasi atas kontrak yang dihapus. AC7 mensyaratkan pengujian perilaku saat login menerima grant ERP yang sudah usang, tetapi tidak ada test auth baru atau perubahan test terkait dalam task T7/N3.

Findings:
- id: F1
  severity: medium
  rule: S01
  path: docs/plans/2026-12-21-remove-integration-api.md
  evidence: AC7 meminta “an auth test”; T7 hanya menambahkan `removed-integration.route.test.ts`, sedangkan daftar edit N3 tidak mencakup test yang memeriksa filtering permission saat sign-in. Penjelasan Codebase findings hanya menunjuk ke `sso.service.ts:110` dan `permissions.ts:86`.
  fix: Tambahkan test auth yang membuktikan stale `ticketing:integration:read` dibuang saat sign-in, lalu masukkan file itu ke Files dan Verification T7.

Coverage: Saya membaca `AGENTS.md`, `CLAUDE.md`, `docs/product-context.md`, seluruh plan, file sumber yang diminta (termasuk `apps/api/src/modules/application/app.routes.ts`, `apps/api/src/modules/integration/integration.routes.ts`, `apps/api/prisma/schema.prisma:30-80`, `apps/api/src/test/migration/drp-baseline.test.ts`, `apps/api/src/test/setup.ts`, `packages/shared/src/rbac/permissions.ts`, `packages/shared/src/enums.ts`, `docs/team.md` Path ownership, dan sidebar config), serta `backend-dev-flow`/`frontend-dev-flow` rules, testing policy, dan flow §5–§7. Saya juga memeriksa rujukan dengan `grep` di `apps/`, `packages/`, `docs/`, `.agents/`, dan `scripts/`.

Limitations: **[Certain]** Discovery menyebut CodeGraph tidak digunakan. Saya tidak memvalidasi ulang seluruh klaim `path:line` pada 631 hasil grep satu per satu; pemeriksaan sumber terfokus mengonfirmasi jalur dan risiko terkait temuan ini. Saya tidak menjalankan test atau gate, sesuai instruksi.```

## Dispositions

- F1 accepted. `sso.callback.test.ts:156-169` expects `ticketing:integration:read` to survive sign-in; after the lock it is dropped. T7 rewrites that case as the AC7 test; AC7 and N3 name it.

Candidate lessons: none (the plan named the test file in N3 but not its role for AC7).

# Review: ticket-assignment — PLAN r3

Reviewed commit: `c80ccd4` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-assignment/review/plan-r3.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Ronde 3 memperbaiki dua temuan ronde 2: cakupan sesi ARC kini jelas, dan RED shared contract menguji simbol khusus S5 setelah rebase S3. Namun, urutan lock yang direncanakan bertentangan dengan dependensi branch yang dijelaskan dalam N1.

Findings:
- id: F1
  severity: high
  rule: feature-plan Task rules 2; docs/ai-development-flow.md §6.2
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-assignment/docs/plans/2026-12-16-ticket-assignment.md:85
  evidence: N1 mewajibkan S5 menunggu kontrak S3 sebelum T4, tetapi catatan 3 dan Execution Context baris 142 menyebut ARC mengerjakan kontrak “untuk semua slices” terlebih dahulu, termasuk S5. Dalam chain S1 ← S2 ← S3 ← S5, lock S5 lebih dahulu membuat S3 tidak dapat dibangun di atas kontrak S5; setelah S3 masuk, kontrak S5 perlu direvisi dan FE dijeda sesuai aturan kontrak setelah lock. Tidak ada langkah re-lock atau urutan eksekusi yang menyelesaikan konflik ini.
  fix: Tetapkan urutan lock sesuai N1: S3 lock sebelum T4 S5. Perjelas cakupan instruksi “ARC untuk semua slices first” agar tidak menjadwalkan lock S5 sebelum S3; jelaskan hand-off dan rebase yang memungkinkan.

- id: F2
  severity: medium
  rule: feature-plan Task rules 3; docs/conventions/testing-policy.md §Shared Zod contracts
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-assignment/docs/plans/2026-12-16-ticket-assignment.md:40
  evidence: T4 menyebut tests baru ditulis dahulu, lalu perintah menjalankan direktori `src/ticket`, `src/lib`, dan `src/department`, tetapi tidak menunjukkan invocation yang menjalankan test-file baru jika file-file itu belum dibuat. Seperti tertulis, `bun test` dapat berjalan sebelum test baru ada, sehingga klaim RED atas simbol S5 belum bisa diverifikasi dari langkah yang ditetapkan.
  fix: Tulis langkah RED dengan perintah yang secara eksplisit memilih file test baru yang sudah dibuat sebelum implementasi kontrak, lalu jalankan gate setelah implementasi.

Coverage: Membandingkan plan penuh dan delta `6a4b025..HEAD`; membaca dispositions r1–r2, feature-plan skill dan template, flow, team ownership/hand-offs, testing policy, QA checklist, module docs/ADR yang dirujuk, serta script package untuk cakupan test. Memeriksa pemetaan AC/BR, task verification, TDD dan typecheck, kepemilikan file, lock/idempotency, precedence 409, roster, ledger, start bundle, dan catatan N1–N14.  
Limitations: Tidak menjalankan tes atau mengubah file, sesuai instruksi. Tidak memverifikasi hasil migration/runtime atau keadaan eksternal Redis, ERP, dan branch S3.

## Dispositions (author)

Changes in `a4d4483`:

- F1 accepted (clarification): Start bundle note 3, Execution Context "Run scope", and N1 say ARC locks every slice contract before any BE or FE track, in the order S2 → S3 → S5; S5 T4 starts only after the S3 contract SHA exists and this branch is rebased onto it (the rebase commit is the S5 Base commit); if the S3 contract changes after the S5 lock, ARC re-locks S5 before any S5 track forks.
- F2 accepted: T4 runs the four new or changed test files by name for the RED (`src/ticket/ticket.schema.test.ts`, `src/ticket/target-default/target-default.schema.test.ts`, `src/lib/boundary.test.ts`, `src/department/person/person.schema.test.ts`), then implements, then runs the shared gate.

Result: REVISE at `c80ccd4`; round 4 checks the changes.

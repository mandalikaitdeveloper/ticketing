# Review: ticket-assignment — PLAN r1

Reviewed commit: `dc80376` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-assignment/review/plan-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Rencana mencakup seluruh AC dan mengatur kepemilikan serta urutan lock dengan cukup rinci. Namun, beberapa verifikasi tidak dapat dijalankan sesuai script yang tersedia, dan ada celah pada pengujian migrasi serta aturan kontrak.

Findings:
- id: F1
  severity: high
  rule: feature-plan §Task rules, Verification; L120
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-assignment/docs/plans/2026-12-16-ticket-assignment.md:40
  evidence: T4 memakai `bun test src/ticket src/lib src/department` dari `packages/shared`, tetapi `packages/shared/package.json` perlu diperiksa untuk memastikan script/glob; lebih jelasnya T8 memakai `bun run --cwd apps/api test src/test/setup.reset.test.ts`, sedangkan script API `test` menambahkan `--path-ignore-patterns '**/migration/**'` dan menerima argumen `--serial` sebelum path. Path spesifik berpotensi tidak dipilih seperti yang dimaksud. Verifikasi harus sesuai script yang berlaku.
  fix: Gunakan invocation yang didukung script package, atau jalankan `bun test --serial ...` dari package yang tepat untuk path tersebut; pastikan file yang dituju benar-benar masuk seleksi.
- id: F2
  severity: high
  rule: docs/conventions/testing-policy.md §Prisma migrations; feature-plan §Task rules 3
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-assignment/docs/plans/2026-12-16-ticket-assignment.md:44
  evidence: T8 menyatakan migrasi mengubah daftar tabel dan foreign key lalu menjalankan `test:migration`, tetapi task tidak mencantumkan tahap RED yang dapat gagal sebelum migrasi ada. Verifikasi migrasi kontrak dijadwalkan setelah T4 membuat migrasinya.
  fix: Nyatakan bagaimana tes migrasi dibuat gagal terlebih dahulu sebelum lock, atau dokumentasikan pengecualian test-first yang sah dengan bukti RED untuk perubahan migrasi.
- id: F3
  severity: medium
  rule: feature-plan §Task rules 3; docs/conventions/testing-policy.md §Shared Zod contracts
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-assignment/docs/plans/2026-12-16-ticket-assignment.md:40
  evidence: T4 menyebut `bun test ... (fails first: the new exports are missing)`, tetapi tidak menetapkan bahwa tes schema baru ditulis sebelum perubahan kontrak. Dengan begitu, urutan RED→GREEN untuk kontrak belum menjadi langkah yang dapat dieksekusi.
  fix: Cantumkan bahwa file tes kontrak ditulis dan dijalankan lebih dulu, lalu lanjut implementasi sampai gate shared lulus.
- id: F4
  severity: medium
  rule: feature-plan §Checklist; docs/ai-development-flow.md §6.2
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-assignment/docs/plans/2026-12-16-ticket-assignment.md:40
  evidence: Daftar perubahan T4 menyebut `TICKET_ACTIONS +6`, tetapi perubahan desain memiliki sembilan baris validator: create, edit, cancel, assign, reject, reassign, change_type, change_priority, dan change_target. Kontrak mencatat 8 nilai. Jika `TICKET_ACTIONS` merepresentasikan seluruh tindakan validator, enum tersebut tidak mencakup `change_target`; tes kesesuaian daftar juga hanya menyebut 8 nilai.
  fix: Cocokkan definisi dan cakupan `TICKET_ACTIONS` dengan kontrak S3/S5, lalu tulis verifikasi yang membuktikan daftar tersebut mencakup setiap tindakan yang benar-benar digunakan.
- id: F5
  severity: medium
  rule: feature-plan §Checklist; docs/qa/README.md §White box testing
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-assignment/docs/plans/2026-12-16-ticket-assignment.md:75
  evidence: T39 meminta satu WB row per BR, tetapi T40 memeriksa setiap BR memiliki WB row saja. `docs/qa/README.md` juga mewajibkan setiap cabang kondisi dan setiap `AppError` mendapat bukti, sedangkan tidak ada cakupan kondisi eksplisit pada T39 selain keterkaitan BR.
  fix: Minta T39 menurunkan baris WB dari setiap BR dan cabang layanan yang berubah, termasuk kedua sisi kondisi dan jalur error sesuai QA checklist.
- id: F6
  severity: medium
  rule: feature-plan §Execution Context; docs/ai-development-flow.md §5 Executor rule
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-assignment/docs/plans/2026-12-16-ticket-assignment.md:133
  evidence: Executor kontrak ARC sudah diisi sebagai Mikael/Claude, padahal instruksi review menyatakan run scope hanya T4–T6 dan start bundle masih harus mengonfirmasi executor. Catatan 123 juga memasukkan `Plan approved` ke daftar roster yang PENDING, tetapi baris 133 tidak mempertahankan status itu secara konsisten sebagai keputusan yang belum ditetapkan.
  fix: Biarkan field executor kontrak `PENDING` sampai start bundle mengonfirmasi pilihan; samakan daftar field PENDING dengan Execution Context.
- id: F7
  severity: medium
  rule: feature-plan §Task rules 1; docs/team.md → Path ownership
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-assignment/docs/plans/2026-12-16-ticket-assignment.md:104
  evidence: T4 memiliki satu commit kontrak, tetapi daftar filenya memasukkan `apps/api/src/test/setup.ts`, sementara T4 juga mencakup migrasi, Prisma schema, dan sejumlah kontrak shared. `apps/api/src/test/setup.ts` dimiliki ARC, tetapi satu task diwajibkan satu commit dalam satu layer; task ini mencampur layer migration dan shared contract dengan perubahan setup test.
  fix: Pisahkan perubahan setup/reset ke task atau commit yang sesuai, atau jelaskan alasan aturan satu layer tidak berlaku untuk perubahan setup sebagai bagian integral contract lock.
- id: F8
  severity: low
  rule: feature-plan §Ledger
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-assignment/docs/plans/2026-12-16-ticket-assignment.md:169
  evidence: Ledger plan dan self-review ARC berakhir pada `6354451`, sedangkan input review menyatakan rencana yang ditinjau berada pada commit `dc80376`; hanya perubahan settings path setelahnya yang tercatat.
  fix: Tambahkan baris ledger untuk commit plan yang direview atau perbarui rentang commit agar mencakup `dc80376`.

Coverage: Saya memeriksa skill dan template plan, lifecycle, team ownership, testing policy, QA checklist, plan, input desain, serta glob script API/web yang dirujuk. Saya meninjau pemetaan AC/BR, urutan S3→S5, dependensi task, kepemilikan path, lock/idempotency dan pemeriksaan 409.  
Limitations: Saya tidak menjalankan tes atau mengubah berkas. Saya tidak memverifikasi hasil migrasi, perilaku runtime, atau status eksternal Redis/ERP.

## Dispositions (author)

Changes in `f893100`:

- F1 rejected: the commands match the package scripts. `bun run --cwd apps/api test <path>` appends the path after the script flags (`bun test --serial --timeout 60000 --path-ignore-patterns '**/migration/**' <path>`), and `cd packages/shared && bun test src/ticket` passed in the S2 contract lock (24 pass, `dc727c2`).
- F2 rejected: the RED of the exact-list migration tests is the expected-red `test:migration` run that T4 records and the T6 hand-off lists, as in S2 (flow §6.2 step 4).
- F3 accepted: T4 writes the shared schema tests first and records the failing run, then changes the contract.
- F4 clarified (the count was right): `TICKET_ACTIONS` after S5 is `edit`, `cancel`, `assign`, `reassign`, `reject`, `change_type`, `change_priority`, `change_target`; `create` is a validator row, not a detail action (T4, N4).
- F5 accepted: T39 derives one WB row per BR and per changed service branch (both sides of each condition, each AppError path); T40 checks it.
- F6 rejected: roster answers are copied (`.agents/skills/feature-plan/SKILL.md:69-71`); the start bundle re-confirms the ARC executor.
- F7 rejected: the contract lock is one commit that includes `apps/api/src/test/setup.ts` (flow §6.2, L111), as in the approved S1 and S2 plans.
- F8 accepted: the ledger gets the review rows in this record's commit.

Result: REVISE at `dc80376`; round 2 checks the changes.

# Review: ticket-request — PLAN r1

Reviewed commit: `907ff15` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs worker (`claude-sonnet-5-5`), position ARC; orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-request/review/plan-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: **[Certain]** Plan ini belum siap disetujui. T4 tidak dapat menjalankan urutan kontrak-lock yang diwajibkan, dan run scope ARC-only tidak cocok dengan hand-off yang dijadwalkan.

Findings:
- id: F1
  severity: high
  rule: feature-plan Task rules 2; flow §6.2
  path: `docs/plans/2026-12-16-ticket-request.md:40`
  evidence: T4 menulis `apps/api/src/test/setup.ts`, lalu berencana menjalankan `apps/api` typecheck dan `test:migration`. Pada team mode, ARC hanya boleh menulis `setup.ts` di bawah `apps/api/src/`; file lain yang disentuh kontrak adalah milik BE. Setelah T4, typecheck juga masih gagal karena caller S1 yang dicantumkan di N2. Flow §6.2 mengizinkan hanya error pada caller yang tercatat, tetapi T4 tidak dapat menyatakan typecheck seluruhnya hijau. Sementara itu `test:migration` direncanakan gagal pada assertion `drp-baseline`, jadi T4 tidak memenuhi instruksi contract lock untuk tes dan typecheck sebelum hand-off.
  fix: Pindahkan pemeriksaan migrasi regresi ke task BE yang memperbarui baseline, atau sediakan jalur verifikasi kontrak yang lulus tanpa mengambil alih file milik BE. Catat error S1 yang diizinkan dan tugas pemilik yang akan menghapusnya; jangan menyatakan typecheck hijau sebelum itu.

- id: F2
  severity: high
  rule: feature-plan Full plan steps 5, 7, 9–10; team mode hand-offs
  path: `docs/plans/2026-12-16-ticket-request.md:24`, `docs/plans/2026-12-16-ticket-request.md:42`, `docs/plans/2026-12-16-ticket-request.md:133`
  evidence: Run scope menyebut ARC berhenti pada T6, tetapi per-position dan T6 mengharuskan ARC lanjut lagi setelah T15/T26 untuk records T27–T28. Catatan start bundle menyebut “cukup sampai ARC”, namun tidak menentukan apakah persetujuan plan hanya mencakup contract hand-off atau seluruh Full plan. Execution mode dan executor BE/FE tetap `PENDING`, tetapi aturan Full plan meminta semua posisi yang dibutuhkan memiliki holder, dan approval start bundle mencakup rencana serta mode.
  fix: Tegaskan bahwa persetujuan plan mencakup seluruh siklus, dengan mode dan semua executor yang dibutuhkan sebelum eksekusi; atau ubah rencana menjadi scope ARC-only yang tidak menjadwalkan track BE/FE, records, dan QA sebagai pekerjaan yang telah disetujui.

- id: F3
  severity: medium
  rule: feature-plan Task rules 2; flow §6.2
  path: `docs/plans/2026-12-16-ticket-request.md:40`, `docs/plans/2026-12-16-ticket-request.md:76`
  evidence: T4 mencantumkan `bun run check:parity` sebelum route backend dan frontend tersedia. Namun N9 menyatakan web route memakai leaf `ticket` dan strict parity akan gagal sampai BE mendaftarkan route. Aturan contract-lock menyebut parity dijalankan pada lock; pengecualian “warnings only” hanya dijelaskan untuk FE worktree, bukan T4. Jadi verifikasi kontrak ini belum runnable sebagai green check sesuai deskripsinya.
  fix: Nyatakan hasil parity yang diharapkan dan statusnya pada T4, atau pindahkan parity yang membutuhkan kedua track ke task setelah merge. Tetap jalankan pemeriksaan parity kontrak yang memang bisa lulus pada tahap lock.

- id: F4
  severity: medium
  rule: feature-plan Full plan steps 5, 8; flow §5 Executor rule
  path: `docs/plans/2026-12-16-ticket-request.md:124`, `docs/plans/2026-12-16-ticket-request.md:125`
  evidence: `Main executor (contract, ARC)` sudah diisi dengan pilihan pengguna, sedangkan aturan Full plan menyatakan setiap field executor tidak boleh diisi sebelumnya dan `PENDING` executor memblokir eksekusi sampai start bundle mencatat jawabannya. Isian “user choice” tercatat sebagai pilihan executor yang sudah diputuskan sebelum approval plan.
  fix: Jadikan field executor ARC `PENDING` sebelum start bundle, lalu catat pilihan pengguna pada approval commit sesuai aturan executor.

Coverage: **[Certain]** Saya membaca plan dan catatannya, dokumen modul ticket, template dan skill feature-plan, aturan workflow dan tim, testing policy, panduan QA, serta skrip package untuk memeriksa perintah dan pemisahan test. Saya memeriksa pemetaan AC/BR, kepemilikan file, urutan kontrak dan FE, rencana idempotency, locking dan precedence 409, roster, ledger, serta start bundle.  
Limitations: Saya tidak menjalankan tes atau mengubah berkas, sesuai instruksi. Saya tidak memverifikasi konfigurasi layanan eksternal atau isi state GitHub.
## Dispositions (author)

Changes in `dbdb735`:

- F1 rejected with evidence: T4 writes only `apps/api/src/test/setup.ts` under `apps/api/src`, which `docs/team.md` gives to ARC. Flow §6.2 allows errors only in recorded callers; T4 limits them to the three S1 callers of N2. The S1 plan used the same form and was APPROVED at PLAN r3. Made explicit: "(expected red, recorded in the T6 hand-off)" on the typecheck and `test:migration` items; N2 names the owner task of each red item.
- F2 accepted (clarification): the start bundle approves the whole plan (T1–T32) and the mode; this run executes only T4–T6; each later track stays blocked until its PENDING executor is answered (Execution Context, Start bundle note 8).
- F3 accepted: T4 runs `bun run check:parity` non-strict (warnings allowed, no error); the strict run waits for O7.
- F4 rejected: the user answered the ARC executor question at the roster question (`start-feature` step 4, 2026-12-16), as flow §5 requires. The field now names that source.

Result: REVISE at `907ff15`; round 2 checks the changes.

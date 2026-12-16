# Review: ticket-request — PLAN r2

Reviewed commit: `c2c1e37` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs worker (`claude-sonnet-5-5`), position ARC; orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-request/review/plan-r2.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: **[Certain]** Dua temuan r1 sudah ditangani: parity non-strict dijadwalkan saat contract lock, dan persetujuan plan dibatasi jelas pada T4–T6 untuk run ini. Namun T4 tetap tidak memenuhi verifikasi wajib contract lock, dan pilihan executor ARC masih diisi sebelum start bundle.

Findings:
- id: F1
  severity: high
  rule: feature-plan Ownership rules 205; flow §6.2
  path: `docs/plans/2026-12-16-ticket-request.md:40`
  evidence: T4 mencantumkan typecheck dengan tiga error S1 yang baru akan hilang setelah rebase menurut N1/N2, serta `test:migration` yang diperkirakan gagal pada assertion baseline. Keduanya bukan verifikasi yang lulus sebelum contract hand-off. Aturan contract lock mengharuskan gate shared dan typecheck API/web, dengan hanya error caller terdaftar yang diizinkan; plan sendiri menyatakan migrasi tetap gagal sampai T8. Selain itu, T4 menulis `setup.ts` sebelum tes migrasi yang gagal tersebut diperbarui oleh BE di T8.
  fix: Jadwalkan contract hand-off setelah S1 merge/rebase dan setelah verifikasi wajib lulus. Atau susun pemeriksaan T4 yang tetap lulus untuk migrasi dan caller terdaftar, lalu pastikan semua regresi yang tersisa punya owner dan tugas pertama setelah hand-off.

- id: F2
  severity: medium
  rule: feature-plan SKILL.md 70–75; flow §5 Executor rule
  path: `docs/plans/2026-12-16-ticket-request.md:124`
  evidence: Plan menyebut executor kontrak ARC sebagai pilihan pengguna pada pertanyaan roster `start-feature` step 4. Namun aturan Full plan secara eksplisit meminta setiap executor tetap `PENDING` sebelum start bundle, lalu ditetapkan di sana; aturan executor juga menyatakan hanya jawaban start bundle yang mengisi field. Penolakan F4 r1 memakai jawaban roster sebagai dasar, tetapi itu tidak sesuai aturan plan yang berlaku.
  fix: Ubah executor ARC menjadi `PENDING` untuk menunggu jawaban start bundle, lalu catat pilihan pengguna di sana. Pertahankan batas run ARC-only dan executor BE/FE yang masih `PENDING`.

Coverage: Membaca plan utuh, delta r2, disposisi r1, aturan feature-plan, workflow §5/§6.2/§6.3/§6.4/§7, team mode dan ownership, testing policy, QA README, package scripts, serta dokumen modul dan ADR untuk memeriksa cakupan desain. Memeriksa pemetaan AC/BR, kepemilikan path, urutan fork/rebase/merge S1, idempotency, locks, precedence 409, roster, ledger, dan start-bundle notes. Disposisi F1/F4 r1 tidak diterima; F2/F3 diterima.

Limitations: Tidak menjalankan tes atau mengubah file sesuai instruksi. Delta berkas `/tmp/ticket-request/review/plan-r2.delta.diff` tidak tersedia untuk dibaca pada sandbox ini; perubahan delta yang bisa diperiksa berasal dari commit diff dan isi plan pada HEAD `c2c1e37`.
## Dispositions (author)

Changes in `c0d6809`:

- F1 partly accepted. The lock Verification form stands: `.agents/skills/feature-plan/SKILL.md:205` says "The lock's Verification is the packages/shared gate plus the app type checks, with errors only in the listed callers (flow §6.2 step 4)". The same line makes each caller fix "the first task of the owning track". Applied: the migration-test task (exact-list migration tests, reset guard, `DATABASE.md`) is now T7, the first `be` task; `requireRole` moved to T8. The T6 hand-off lists each red item with its first-task owner.
- F2 rejected: `.agents/skills/feature-plan/SKILL.md:69-71` (step 5) says "Copy the run shape and roster answers from `start-feature` step 4 (`Transport`, `Orchestrator`, executors, …)". The ARC executor is the user's roster answer, copied, not pre-filled.

Result: REVISE at `c2c1e37`; round 3 checks the changes.

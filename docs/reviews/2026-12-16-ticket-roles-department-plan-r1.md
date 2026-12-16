# Review: ticket-roles-department — PLAN r1

Reviewed commit: `7bc8974` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs worker (`claude-sonnet-5-5`), position ARC; orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-roles-department/review/plan-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Plan ini belum siap untuk start bundle. Verifikasi coverage AC dan dependensi tugas FE tidak cocok dengan aturan plan serta testing policy.

Findings:
- id: F1
  severity: high
  rule: feature-plan checklist / L007
  path: docs/plans/2026-12-16-ticket-roles-department.md:63
  evidence: T27 meminta satu kasus QA untuk setiap AC selain AC20, tetapi AC31 disebut membutuhkan sesi ERP langsung dan bukan bagian S1 yang dapat diverifikasi dalam QA tanpa kondisi tambahan. Rencana menyatakan semua baris harus PASS, namun tidak menetapkan prasyarat akses ERP atau hasil ketika sesi tidak tersedia. Ini membuat kriteria selesai tidak dapat dijalankan secara konsisten.
  fix: Nyatakan prasyarat sesi ERP dan jalur bukti untuk AC31, atau tetapkan secara eksplisit cara menangani AC31 saat sesi tidak tersedia sesuai aturan QA.

- id: F2
  severity: medium
  rule: feature-plan Task rules 2; docs/ai-development-flow.md §6.2
  path: docs/plans/2026-12-16-ticket-roles-department.md:57
  evidence: T22 menjalankan `check:parity` dengan “warnings only” dan menyebut strict parity menunggu merge BE. Namun aturan mewajibkan `check:parity --strict` pada tugas FE terakhir; T22 bukan tugas FE terakhir karena T23 dan T24 menyusul. T24 juga tidak memuat verifikasi strict parity.
  fix: Tambahkan `bun run check:parity --strict` ke verifikasi tugas FE terakhir sebelum hand-off, atau revisi pengurutan agar tugas terakhir FE mencakup pemeriksaan tersebut.

- id: F3
  severity: medium
  rule: docs/conventions/testing-policy.md — test-first
  path: docs/plans/2026-12-16-ticket-roles-department.md:44
  evidence: T8 mengubah `setup.ts` lewat T4, lalu menambahkan tes reset. N5 menjelaskan mutasi manual pada salinan untuk membuktikan tes gagal, tetapi verifikasi T8 tidak mencatat bukti mutasi dalam ledger. Kebijakan memerlukan catatan mutasi ketika tes ditulis setelah kode.
  fix: Tambahkan bukti mutasi yang diwajibkan ke verifikasi T8 dan format ledger, termasuk hasil kegagalan saat penghapusan `persons` dihilangkan.

- id: F4
  severity: low
  rule: feature-plan gate, step 7
  path: docs/plans/2026-12-16-ticket-roles-department.md:22
  evidence: Catatan start bundle menyebut “Setuju plan” bersamaan dengan mode eksekusi, tetapi tidak menyebut persetujuan module docs dan plan bersama sebagai keputusan start bundle; plan juga menyatakan ADR diterima saat start bundle, sementara index ADR:22 menyebut “Accepted at the start bundle”. Informasi ini konsisten, tetapi catatan tidak menyertakan tindakan PRD `Next: USER` sebelum bundle seperti yang diwajibkan gate.
  fix: Tambahkan catatan bahwa PRD row diubah menjadi `Next: USER` sebelum start bundle, status tetap `designed`.

Coverage: Membandingkan plan dan index ADR terhadap feature-plan skill/checklist, alur §5–§7, testing policy, QA guide, team ownership/hand-offs, roster dan Execution Context, task ownership, keterkaitan BR/AC, dependensi kontrak, test glob yang terlihat, dan cakupan desain S1.  
Limitations: Tidak menjalankan tes atau mengubah berkas sesuai batas read-only. Tidak memeriksa isi setiap aturan katalog backend/frontend secara menyeluruh; temuan dibatasi pada isu plan yang terlihat dari target dan aturan yang dirujuk.
## Dispositions (author)

Fixed in `6377b51`:

- F1 accepted: T27 names the ERP prerequisite for AC31 and every web login case; N11 adds the `Blocked (environment)` handling, because `docs/qa/README.md` has no blocked-case rule (lines 54, 65 know only PASS and FAIL). Start bundle note 6 shows it.
- F2 partly rejected: `feature-plan` Task rules 2 runs `check:parity` without `--strict` in the `fe` track, because the backend routes arrive at the merge. T22 stays; T25 (ARC records, after the merges) runs `check-parity --strict`; N9 explains it; T23 states "non-strict until the merge; strict in T25".
- F3 accepted: T8 requires the mutation check of `docs/conventions/testing-policy.md` (L009) with the failing output in the ledger.
- F4 accepted: start bundle note 7 sets the PRD row to `Next: USER` before the bundle.

Result: REVISE at `7bc8974`; round 2 checks the fixes.

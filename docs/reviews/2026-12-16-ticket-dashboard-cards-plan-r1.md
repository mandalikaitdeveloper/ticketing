# Review: ticket-dashboard-cards — PLAN r1

Reviewed commit: `c5d6cec` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `medium` (task brief roster), `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`), inline, position ARC (Mikael) · Prompt: `/tmp/ticket-dashboard-cards/review/plan-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Plan Full tier ini memiliki celah test-first pada tes migrasi dan cakupan QA untuk AB6–AB7. Struktur task, ownership, urutan contract lock, dan pemetaan BR/AC yang saya periksa selain itu konsisten.

Findings:
- id: F1
  severity: medium
  rule: feature-plan Task rules 3; testing-policy
  path: docs/plans/2026-12-16-ticket-dashboard-cards.md:45
  evidence: T4 sudah menjalankan migrasi pada database dev dan test. T8 baru menambahkan tes migrasi setelah T4, lalu mengharapkan tes gagal karena indeks belum ada. Pada urutan Depends, indeks sudah tersedia sebelum tes ditulis.
  fix: Pindahkan tes migrasi ke T4 sebelum migrasi diterapkan, atau ubah urutan dan Verification agar tes benar-benar gagal sebelum perubahan diuji.
- id: F2
  severity: medium
  rule: feature-plan Checklist; docs/qa/README.md → Black box testing
  path: docs/plans/2026-12-16-ticket-dashboard-cards.md:63
  evidence: README menandai AB6 dan AB7 sebagai QA black box. T24 hanya menyebut satu kasus per AC dan kasus negatif, batas, serta izin. T13 juga meminta kasus QA untuk AB6 dan AB7, tetapi T24 tidak menyebut skenario tersebut secara konkret.
  fix: Tambahkan verifikasi T24 yang meminta kasus black box untuk AB6 dan AB7, termasuk perubahan target oleh IT Admin dan balasan pertama sesuai definisi S6.

Coverage: Seluruh task T1–T27, catatan N1–N12, ownership, start bundle, Execution Context, GitHub, dan ledger; pemetaan BR1–BR15, AC1–AC26, AB1–AB8; sebagian aturan plan, QA, dan pola script test dari package manifest.  
Limitations: Tidak menjalankan tes atau perintah mutasi, sesuai instruksi. Tidak memeriksa setiap baris seluruh dokumen konteks dan katalog aturan; saya hanya membaca bagian yang diperlukan untuk temuan dan klaim yang diperiksa.
## Dispositions (author)

Fixed in `154b7bb`:

- F1 (medium) — accepted. `apps/api/src/test/migration/**` is a BE path (`docs/team.md` → Path ownership: `apps/api/**` is BE), so the test cannot move into the ARC lock T4. T8 now proves RED by a mutation (L009, `docs/conventions/testing-policy.md`): drop the index in the worktree `_test` database, see the test fail, create the index again from `migration.sql`, see it pass, and record both runs.
- F2 (medium) — accepted. T24 now names the black-box cases of AB6 (target moved by the IT Admin; the history shows it) and AB7 (short first reply; counted as S6 defines it; no per-staff average).

The same commit also fills `## GitHub` with the issue numbers #58 to #62 by track (read with `gh issue list --milestone ticket-dashboard-cards`). Round 2 reviews this delta too.

Candidate lessons: F1 is a new case of L009 (a test after its code needs a mutation run). The plan template already points to L009 through the testing policy, so no new lesson.

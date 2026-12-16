# Review: it-calendar — PLAN r1

Reviewed commit: `e3e8072` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `medium` (roster answer), `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`), inline session · Prompt: `/tmp/it-calendar/review/plan-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Plan ini mencakup seluruh AC dan BR secara umum, serta urutan kontrak, kepemilikan berkas, dan jalur test sesuai sebagian besar SOP. Dua verifikasi perlu diperjelas: prasyarat build API sebelum typecheck web dan assertion lengkap untuk AC21.

Findings:
- id: F1
  severity: medium
  rule: L024
  path: docs/plans/2026-12-16-it-calendar.md:32,40
  evidence: Baris 32 menyatakan typecheck web memerlukan `bun run --cwd apps/api build` sekali per worktree. Verifikasi T4 menjalankan `apps/web typecheck` tanpa build tersebut.
  fix: Tambahkan perintah build API ke Verifikasi T4 sebelum typecheck web.
- id: F2
  severity: medium
  rule: L007
  path: docs/plans/2026-12-16-it-calendar.md:46-47
  evidence: AC21 mensyaratkan judul `Akses folder` tetap persis dan `type` tidak dikirim. T10 hanya menyebut “no type in any entry”; T11 tidak mencantumkan AC21. Jadi assertion judul persis untuk Dani dan Rina tidak ditugaskan secara eksplisit.
  fix: Tambahkan assertion AC21 yang memeriksa judul dan ketiadaan `type` pada Verifikasi T11.

Coverage: [Certain] Saya membaca instruksi repo, konteks produk, bagian 5–7 alur kerja, seluruh plan dan dokumen modul, ADR 0019, katalog skill dan aturan backend/frontend, serta sumber package, test glob, penamaan, parity, dan ownership yang diminta. Saya mencocokkan AC1–AC47 dan BR1–BR24 dengan verifikasi tugas.
Limitations: [Certain] Saya tidak menjalankan test atau gate sesuai instruksi review.

## Dispositions

- F1 (medium, L024): accepted. T4 ran the web type check without the API build. Fixed in `db4798a`: T4 Verification runs `bun run --cwd apps/api build` before `apps/web typecheck`.
- F2 (medium, L007): accepted. AC21 had no explicit wire assertion. Fixed in `db4798a`: T11 asserts the exact title for Dani and Rina and the absence of a `type` key for every viewer.

## Candidate lessons

- None new: both findings are known lessons (L024, L007) that the plan text named but one task row missed.

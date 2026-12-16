# Review: ticket-reply-attachment — PLAN r2

Reviewed commit: `513b939` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `medium` (user choice 2026-12-16), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/plan-r2.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: **[Certain]** Perbaikan F1 dan F2 dari round 1 berlaku: executor ARC kini `PENDING`, dan dependensi T10→T11 serta T36→T37 sudah berantai. Masih ada satu celah verifikasi medium: urutan prioritas 409 yang disepakati belum diuji ketika versi, status, dan berkas tidak valid bertabrakan.

Findings:
- id: F1
  severity: medium
  rule: docs/conventions/testing-policy.md → Planning and review; feature-plan Task rules 3
  path: docs/plans/2026-12-16-ticket-reply-attachment.md:50-53
  evidence: T14 hanya menyebut kasus versi kedaluwarsa yang menang atas status salah (AC20). Catatan N10 menyebut urutan pemeriksaan, tetapi skenario verifikasi tidak menguji versi kedaluwarsa bersama berkas tidak valid, atau status salah bersama berkas tidak valid. Karena desain menetapkan urutan `STALE_VERSION` → `INVALID_STATUS_TRANSITION` → penolakan berkas, tes yang ada belum membuktikan prioritas 409 secara lengkap.
  fix: Tambahkan kasus pada T14 untuk kombinasi versi kedaluwarsa dan berkas tidak valid, serta status salah dan berkas tidak valid. Pastikan responsnya mengikuti urutan D12.

Coverage: **[Certain]** Membaca aturan PLAN dan template, plan S3, catatan review r1 dan disposisinya, delta `c42322b..HEAD`, dokumen desain yang relevan, serta aturan team, testing, dan QA. Memeriksa pemetaan AC/BR, task Verification dan dependensi, ownership, perubahan kontrak S2 dan caller, urutan S2→S3→S5, precondition storage/Redis, idempotency, lock, prioritas 409, Execution Context, ledger, dan start bundle.  
Limitations: Tidak menjalankan tes atau memverifikasi layanan eksternal/GitHub, sesuai batas review read-only. Tidak meninjau ulang keputusan desain yang sudah disetujui.

## Dispositions (author)

Changes in `44ab94a`:

- F1 accepted: T14 tests the order of checks with an invalid file: stale `version` + invalid file → 409 `STALE_VERSION`; wrong status + invalid file → 409 `INVALID_STATUS_TRANSITION`; valid version and status + invalid file → 422 (content) or 413 (size); no object put and no reply row in each case (AC7, AC20, AC22, AC24, AC26). The delete routes take no files; T16 already covers their stale-version and wrong-status cases.

Result: REVISE at `513b939`; round 3 checks the change.

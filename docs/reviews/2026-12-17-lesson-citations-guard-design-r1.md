# DESIGN review: docs/lesson-citations-guard, commit 727c2e3, round 1

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Author: claude:claude-opus-5-5. Stage: DESIGN (workflow-docs review, flow §2.0).

## Reply of the reviewer (as received)

Verdict: REVISE
Summary: **[Certain]** Empat lesson impor mempertahankan aturan dari DRP, dan sitasi yang diperiksa mengarah ke lesson Ticketing dengan aturan yang sama. Langkah baru L174 belum dapat dijalankan dengan izin agen yang tercatat dan tidak memastikan branch PR tersedia untuk `git diff`.

Findings:
- id: F1
  severity: medium
  rule: -
  path: .agents/skills/bug-fix/SKILL.md:79
  evidence: Langkah meminta `gh pr list` dan `git diff origin/main...origin/<branch>`. Di `.claude/settings.json:46`, `Bash(gh *)` berada dalam daftar `ask`, bukan `allow`; daftar worker di `.agents/skills/orchestrator/references/transports.md` juga tidak mengizinkan `gh`. Selain itu, `gh pr list` hanya memberi nama branch dan tidak mengambilnya. Jika branch PR belum ada sebagai `origin/<branch>` lokal, perintah `git diff` gagal.
  fix: Sediakan cara baca PR yang diizinkan untuk agen dan ambil branch PR sebelum menjalankan `git diff`, atau sesuaikan langkah dengan tool yang tersedia.

Coverage: Membaca `AGENTS.md`, `.agents/prompt-review.md` bagian workflow-docs DESIGN dan self-check, plan mini, seluruh diff, lesson DRP L170/L171/L172/L176, `docs/lessons/README.md`, L174, `docs/team.md` bagian Position boundary dan Position guard, `.agents/skills/bug-fix/SKILL.md`, `.agents/skills/orchestrator/references/transports.md`, `.claude/settings.json`, serta seluruh hasil pencarian sitasi L159+ di `.agents/`. Memeriksa kesamaan aturan impor, kecocokan sitasi, guard L174, indeks lesson, dan potensi konflik dengan batas posisi tim.

Limitations: Tidak menjalankan tes atau gate sesuai instruksi. Tidak memverifikasi langsung apakah branch PR tertentu tersedia di remote lokal; kegagalan dijelaskan sebagai skenario.
## Outcome

REVISE. F1 (medium) accepted: `gh` is in the `ask` list of `.claude/settings.json`, and `git diff` needs a fetched branch. Fixed in 12cb392: the step uses `git fetch`, `git branch -r --no-merged`, and `git diff --quiet` only; `gh pr list` is optional.

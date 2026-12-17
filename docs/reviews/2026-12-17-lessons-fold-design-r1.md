# DESIGN review: docs/lessons-fold-2026-12-17, commit ac48832, round 1

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Author: claude:claude-opus-5-5. Stage: DESIGN (lesson fold, flow §2.0).

## Reply of the reviewer (as received)

Verdict: REVISE  
Summary: **[Certain]** Baris owner L159–L170 dan L173 memuat seluruh syarat lesson dan berakhir dengan ID. Namun, owner L176 hanya memuat klausa pertama lesson; klausa kedua hilang, sehingga fold belum mempertahankan seluruh aturan.

Findings:
- id: F1
  severity: high
  rule: -
  path: .agents/skills/backend-testing/SKILL.md:130
  evidence: Baris baru berbunyi “In a `mock.module` factory, copy the real exports first. Never close a shared module singleton in a test file (L176).” ID hanya menempel pada kalimat kedua, bukan baris mandiri; kalimat pertama juga tidak berakhir dengan ID. Ini melanggar syarat bahwa satu aturan utuh harus berdiri sendiri dan berakhir dengan ID.
  fix: Satukan kedua larangan menjadi satu instruksi yang mandiri dan akhiri instruksi itu dengan `(L176)`.

Coverage: AGENTS.md; bagian “Fold” di `.agents/skills/lessons-learned/SKILL.md`; plan mini; diff; deleted rules; indeks README; baris owner untuk L159–L170 dan L173–L178; catatan ID L171 dan L172. Saya membandingkan aturan owner yang ditambahkan dan empat aturan owner yang sudah ada terhadap teks lesson.
Limitations: Diff terpotong oleh batas output saat dibaca; saya memeriksa baris owner yang relevan secara terpisah. Tidak menjalankan tes atau gate, sesuai instruksi.
## Outcome

REVISE. F1 accepted: the L176 owner line was two sentences with the id on the second. Fixed in f1ce202: one 20-word sentence that ends with `(L176)`.

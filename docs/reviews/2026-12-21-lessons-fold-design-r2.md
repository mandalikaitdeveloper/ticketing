# DESIGN review r2 — lessons fold 2026-12-21

- Reviewed commit: `cd9e4bc3865644e27870ba7bd7e4dc94dd0d6a0f`
- Reviewer: codex-cli 0.179.0, `gpt-6-luna`, effort `medium`, `codex exec -s read-only`; one excerpt file per lesson, read with `cat`/`sed -n`/`rg`, no `git` (L215)

## Reply

Verdict: REVISE
Summary: [Likely] Sebagian besar pelipatan mempertahankan aturan dan menunjuk ke owner yang tepat. L201 kehilangan syarat bahwa kontrol NUL ditolak karena Postgres menghasilkan 500, sedangkan aturan H02 hanya menyebut penolakan U+0000 oleh Postgres; L205 juga memakai nama helper yang tidak ada.

Findings:
- id: F1
  severity: medium
  rule: L201
  path: .agents/skills/backend-dev-flow/references/rules.md:126
  evidence: Aturan lama meminta pemeriksaan untuk mencegah U+0000 mencapai Postgres dan menghasilkan 500. Baris H02 menyebut penyebabnya, tetapi tidak menyatakan hasil validasi yang diwajibkan.
  fix: Nyatakan bahwa validasi menolak U+0000 sebelum penulisan, sehingga permintaan tidak menghasilkan 500.

- id: F2
  severity: medium
  rule: L205
  path: .agents/skills/backend-dev-flow/references/rules.md:127
  evidence: Baris H03 menyebut `assertFitsPgInt`, tetapi hasil `rg` menunjukkan ekspor helper tersebut berada di `apps/api/src/lib/pg-int.ts`; teks yang cocok tidak membuktikan pemanggilannya berlaku untuk ID di body.
  fix: Pertahankan syarat bahwa pemeriksaan berlaku untuk ID path maupun body yang memetakan ke kolom Postgres `integer`.

Coverage: L182, L201, L202, L203, L204, L205, L206, L207, L208, L209, L210, L212, L213, L214, L215, L216
Limitations: Pemeriksaan terbatas pada empat berkas yang diminta dan hasil dua perintah konfirmasi. Tidak memeriksa isi owner file di luar excerpt atau perubahan lain dalam commit.
## Dispositions

- F1 (medium): accepted. H02 now says a U+0000 value answers 422 before the write, never 500.
- F2 (medium): accepted. The old L205 names a path or body id. H03 now says "a path or body id" and the bound 2147483647.
- Review cap 2 reached; one scope-limited round on the fix diff follows (`.agents/prompt-review.md` rule 5).
- Candidate lesson: none new. The excerpt file made the reads complete; L002 covers slice size.

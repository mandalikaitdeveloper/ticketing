# CODE review r1 — staging integration branch

Reviewed commit: `81ea9f2` (branch `chore/staging-branch`, base `origin/main` `9557541`) · Reviewer: Codex CLI `gpt-6-luna`, effort medium, read-only · 2026-12-18

Verdict: REVISE.

## Dispositions

- **F1 (medium), back-merge base:** accepted. `prBaseBranch("main")` returned `main`; the back-merge PR (head `main`) has the base `staging`. Fix dispatched to the worker, with tests.
- **F2 (medium), team-queue holders:** accepted. `scripts/team-queue.ts:234` read the holders from the working tree. They must come from `policyFromStaging()`.
- **F3 (low), sentence length:** accepted. `docs/testing/ci.md:85` was one 82-word procedural sentence.

## Raw reply

Verdict: REVISE

Summary: [Certain] Ada dua cacat pada pemilihan sumber kebijakan dan base PR. Back-merge `main` → `staging` juga tidak dapat memakai aturan base yang ditambahkan.

Findings:

- id: F1
  severity: medium
  rule: User decision 4; flow §2.0.1
  path: [scripts/branch-base.ts:14](scripts/branch-base.ts:14)
  evidence: `prBaseBranch("main")` menghasilkan `main`. Namun, untuk back-merge dengan head `main`, base yang benar adalah `staging`. Akibatnya, `bun scripts/branch-base.ts` memilih ref yang salah, dan pemeriksaan berbasis helper menghitung diff terhadap `main`. `gh.ts` juga memilih `main` sebagai base default saat membuat PR dengan head `main`.
  fix: Tambahkan cara eksplisit untuk memilih base back-merge `staging`, lalu gunakan pilihan itu pada alur back-merge dan dokumentasi merge. Tambahkan pengujian untuk kasus tersebut.

- id: F2
  severity: medium
  rule: User decision 6; plan T3
  path: [scripts/team-queue.ts:235](scripts/team-queue.ts:235)
  evidence: `team-queue` membaca `docs/team.md` dari working tree, lalu [baris 237](scripts/team-queue.ts:237) memakai isinya untuk menampilkan pemegang posisi. `policyFromStaging()` hanya memasok kebijakan untuk `--mine`; hasil daftar biasa masih dapat menampilkan pemegang yang berbeda dari `origin/staging`.
  fix: Gunakan `policy.config` dari `policyFromStaging()` untuk pemegang posisi pada semua mode. Pertahankan pembacaan status rilis dari `origin/main`.

- id: F3
  severity: low
  rule: ASD-STE100 sentence limits
  path: [docs/testing/ci.md:85](docs/testing/ci.md:85)
  evidence: Baris yang diubah memuat instruksi prosedural panjang tentang checkout base PR, pengambilan head, pemeriksaan posisi, dan perilaku skip. Kalimat tersebut melebihi batas 20 kata untuk kalimat prosedural.
  fix: Pecah instruksi menjadi kalimat pendek dengan satu tindakan per kalimat.

Coverage: [Certain] Membaca aturan review, `AGENTS.md`, `CLAUDE.md`, konteks produk, plan, workflow SOP Gate, helper base, skrip dan tes yang disebutkan, `POLICY.md`, serta hasil pencarian konsistensi branch model di dokumen dan skills. Memeriksa aturan merge diff dan patch-id. Tidak menjalankan tes atau gate sesuai aturan review.

Limitations: [Certain] Pemeriksaan ini hanya mencakup diff `origin/main...HEAD` pada commit `81ea9f2`. Tidak memverifikasi hasil CI atau perilaku skrip melalui eksekusi.
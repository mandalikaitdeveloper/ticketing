# CODE review lessons delta r1 — ticket-multi-assignee

- Reviewed commit: `b6a339c` (delta `e2dc6df..b6a339c` -- docs/lessons)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`

## Reply

Verdict: APPROVED
Summary: [Certain] Delta `e2dc6df..b6a339cb` hanya mengubah dokumentasi. Log CI dan commit perbaikan mendukung aturan L214. Kedua temuan berkeparahan rendah.

Findings:

- id: F1
  severity: low
  rule: "-"
  path: docs/lessons/L214-restrict-code-differs-by-postgres-version.md:12
  evidence: Entri menyebut tiga tes lama. Ada empat berkas tes migrasi yang sudah menerima kedua kode, termasuk `ticket-reply.migration.test.ts:269`.
  fix: Ganti kalimat terakhir dengan `Existing migration tests already accept both codes.`
- id: F2
  severity: low
  rule: L032
  path: docs/lessons/L214-restrict-code-differs-by-postgres-version.md:24
  evidence: Commit `e2dc6df` memperbaiki tes. Commit berikutnya, `b6a339cb`, baru menambahkan L214. Skill meminta pelajaran disertakan dalam commit perbaikan.
  fix: Untuk insiden berikutnya, sertakan pelajaran dan perbaikannya dalam satu commit.

Coverage: [Certain] Diff tersimpan identik dengan diff Git untuk `docs/lessons`. Judul berisi lima kata. Kelima bagian tersedia. Aturan tunggal berisi 18 kata dan identik dengan baris indeks. Panjang kalimat memenuhi batas. Nilai `Source: execution` valid. Log CI menunjukkan kode aktual `23503`, kode harapan `23001`, dan nama constraint yang sama. Commit `e2dc6df` memeriksa kode serta nama constraint.

Limitations: Verifikasi run `50348873525` menggunakan log lokal dan ledger. Akses langsung ke GitHub berada di luar cakupan ulasan.
## Dispositions (QA)

- F1, F2 (low) — accepted risk: wording of L214 (four older tests, not three) and the lesson landing one commit after its fix. A change would move the head outside the exempt paths.

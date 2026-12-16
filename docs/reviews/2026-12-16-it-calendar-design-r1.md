# Review: it-calendar — DESIGN r1

Reviewed commit: `95fc500` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `medium` (roster answer), `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`), inline session · Prompt: `/tmp/it-calendar/review/design-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: **[Certain]** Desain menetapkan batas 2.000 item pada respons, tetapi query tiket terbuka belum dibatasi. Ada dua koreksi kecil pada keputusan indeks dan klaim kesegaran data.

Findings:
- id: F1
  severity: medium
  rule: S22 (API4:2023)
  path: docs/modules/it-calendar/data.md:61
  evidence: Query mengambil semua tiket terbuka sebagai kandidat, lalu layanan membuang yang tidak menyentuh jendela. Skenario: banyak tiket lama tetap terbuka, lalu pengguna berulang kali meminta jendela pendek; database dan layanan tetap memproses semua tiket itu. Batas 2.000 item baru berlaku setelah filter di [api.md:57](docs/modules/it-calendar/api.md:57).
  fix: Batasi jumlah kandidat yang dibaca atau rumuskan filter SQL yang membatasi kandidat sebelum pemrosesan; tetapkan perilaku saat batas kandidat terlampaui.
- id: F2
  severity: low
  rule: D02
  path: docs/modules/it-calendar/README.md:245
  evidence: [data.md:63](docs/modules/it-calendar/data.md:63) menetapkan keputusan indeks bersyarat berdasarkan `EXPLAIN`, tetapi tabel SOP decisions tidak mencatat D02. Aturan D02 mewajibkan indeks untuk kolom pada query yang sering dipakai.
  fix: Catat keputusan D02 di SOP decisions dan sertakan akses ke riwayat penugasan terbaru dalam evaluasi indeks.
- id: F3
  severity: low
  rule: FD05
  path: docs/architecture/0019-it-work-calendar-read.md:28
  evidence: ADR menyatakan data paling lama 60 detik, sedangkan [ui.md:145](docs/modules/it-calendar/ui.md:145) hanya menetapkan `staleTime` 60 detik. `staleTime` sendiri tidak menjadwalkan pembacaan ulang berkala.
  fix: Hapus klaim batas 60 detik, atau tetapkan mekanisme refetch yang menjamin batas tersebut.

Coverage: Target README, ui, api, data, flow, dan ADR 0019; AGENTS.md, CLAUDE.md, product-context.md; schema Prisma; boundary dan RBAC shared; ADR 0015; referensi assignment dan department; FRM §X, §XVIII, KL-01–KL-08; katalog backend/frontend dan aturan DS terkait. Evaluasi read-only: tidak ada write untuk idempotency, tidak ada race pada snapshot read, dan D09 tidak mengizinkan query per tiket.

Limitations: Tidak membaca implementasi karena tahap ini menilai desain. Fakta S6 dan S8 masih menunggu kontrak terkunci, sesuai keputusan Q1. Tidak menjalankan tes atau gate.

## Dispositions

- F1 (medium, S22 / API4:2023): accepted. The open-ticket candidates were unbounded. Fixed in `dcd316f`: data.md → Data rules adds an SQL bound (bar start before the end of `to`; target on or after `from` or today on or after `from`) and a candidate cap of 2 001 rows that refuses the read before any bar is computed. api.md error row, flow.md order of checks, ADR 0019 decision 5, README A2 and AC42 follow.
- F2 (low, D02): accepted. Fixed in `dcd316f`: SOP decisions rows D02 and S22; data.md → Index names the latest assignment row in the `EXPLAIN` scope.
- F3 (low, FD05): accepted. Fixed in `dcd316f`: ADR 0019 consequence and ui.md → List loading mode say that the web does not poll and reads again on focus, reconnect, and navigation after the data is stale.

## Candidate lessons

- A read cap after the filters does not bound the work before them. Put the cap on the rows read (API4:2023). Covered by the fix; no new incident, so no lesson file.

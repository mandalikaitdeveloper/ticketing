# CODE review — rbac-per-action-keys QA fixes r2

Date: 2026-12-17 · Reviewer: codex:gpt-6-luna (effort medium, read-only) · Author: claude:claude-sonnet-5-5 (Orca dd9c408a)
Commit reviewed: ec6bf06 · Scope: `git diff 7339964..ec6bf06` (delta)

Verdict: REVISE

Summary: [Certain] Penguncian advisory menutup race pada pemeriksaan orang yang ada, dan SQL memakai tagged template. Saya menemukan masalah baru pada integrasi pengujian: helper `lockWaiters`/`waitUntil` perlu diverifikasi terhadap fixture yang diimpor; tidak tersedia seluruh isi fixture dan katalog dalam keluaran tinjauan.

Findings:

- id: F1
  severity: medium
  rule: D12–D14, T07
  path: `apps/api/src/modules/auth/auth.service.ts:75`
  evidence: `startSession` mengambil advisory lock sebelum pemeriksaan dan `recordLogin`. Semua pemanggil produksi `recordLogin` yang ditemukan hanya berasal dari `startSession`. Urutan login lock → department upsert → person upsert konsisten; query lain yang mengunci department lalu person tidak ditemukan dalam jalur produksi. Namun tes menahan lock secara manual, lalu memulai login kedua; tes ini hanya membuktikan alur jika `lockWaiters()` mendeteksi waiter dan `waitUntil()` menunggu dengan benar. Isi helper tidak ditinjau, sehingga klaim bahwa tes gagal tanpa lock belum dapat dipastikan.
  fix: Pastikan implementasi `lockWaiters` dan `waitUntil` mengamati waiter PostgreSQL dan gagal dengan batas waktu jika tidak ada waiter. Sertakan bukti mutasi yang menghapus lock membuat tes gagal.

- id: F2
  severity: low
  rule: -
  path: `apps/api/src/modules/auth/auth.service.ts:78`
  evidence: Ada spasi hilang pada `const earnsRow =identity.permissions...`.
  fix: Ubah menjadi `const earnsRow = identity.permissions...`.

Coverage: Delta tiga file kode/test dan catatan security; pencarian seluruh pemanggil `recordLogin` dan penulis person dalam `apps/api/src`. F2 judul test diperbaiki. SQL advisory memakai tagged template dan lock berada sebelum pemeriksaan. Tidak ditemukan deadlock dari urutan penguncian yang terlihat.

Limitations: Saya tidak menjalankan tes atau gate sesuai instruksi. Saya tidak dapat memverifikasi isi helper tes atau hasil uji mutasi dari delta ini.
## Disposition (orchestrator)

- F1: rejected with evidence. `lockWaiters` (`apps/api/src/test/ticket/ticket.fixture.ts:262`) counts the sessions with `wait_event_type = 'Lock'` in `pg_stat_activity`; `waitUntil` (`:304`) throws "race setup timed out" after 250 tries of 20 ms. The worker's mutation run (startSession without `lockLoginOfSub`) failed the race test with that error (`/tmp/rbac/qafix/d2-mut.txt`: 1 fail). Seven other race tests use the same helpers.
- F2: accepted, fixed in a52d8f1 (whitespace only; API typecheck 0).

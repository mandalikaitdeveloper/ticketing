# Review: ticket-reply-attachment — DESIGN r17

Reviewed commit: `df89145` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r17.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan round 16 menjelaskan bahwa Hono mem-buffer multipart sebelum pemeriksaan batas per file. Namun klaim bahwa siklus sweep selesai pada hari yang sama belum didukung oleh perilaku cursor dan jadwal yang didokumentasikan.

Findings:
- id: F1
  severity: medium
  rule: J03, J09
  path: docs/modules/ticket/reply/flow.md:233-234
  evidence: Sweep berjalan maksimal 10 halaman per job dan menjadwalkan job lanjutan segera. Setelah enqueue lanjutan gagal, desain mengatakan sweep baru mencoba lagi pada jadwal harian dengan cursor tersimpan. Karena itu satu siklus dapat melewati satu hari meskipun Redis dan queue kembali menerima job; klaim “a cycle finishes the same day” dan batas pemeriksaan dua hari tidak berlaku untuk kegagalan enqueue yang pulih sebelum jadwal harian berikutnya. ADR 0014:73 mengulang klaim tersebut.
  fix: Dokumentasikan pemulihan segera dari cursor tersimpan setelah enqueue gagal, atau batasi jaminan waktu dengan syarat bahwa enqueue berantai berhasil. Selaraskan flow, ADR 0014, dan AC65.

Coverage: Membaca disposisi r1–r16, delta `1054056..HEAD`, seluruh dokumen target, aturan desain, cakupan BR/AC dan sumber elemen UI, upload multipart dan batasnya, idempotensi, model data, link presigned, delete dan cleanup, perubahan kontrak S2, serta Delta slice.

Limitations: Tidak menjalankan tes atau memeriksa implementasi, sesuai batas review DESIGN read-only.

## Dispositions (author)

Fixed in `63c7575`:

- F1 accepted: the 15-minute cleanup run also reads the sweep cursor; when a cursor exists and the sweep lock is free, it enqueues the next sweep job from that cursor (same cursor-derived `jobId`). The guarantee is stated once: while the queue accepts jobs, a cycle finishes the same day; after a queue outage it resumes within 15 minutes of recovery; an orphan is checked at most 2 days after its creation plus the outage time (`flow.md` "Resume" and "Sweep cursor", ADR 0014, AC65).

Result: REVISE at `df89145`; round 18 checks the fix (cap lifted by the user).

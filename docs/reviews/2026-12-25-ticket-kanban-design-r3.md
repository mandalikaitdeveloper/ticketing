# DESIGN review r3 — ticket-kanban

- Reviewed commit: `3e69beb17f734533b94b7b633b8f242fb4b890c8` (delta `bfdc6269..3e69beb1 -- docs/modules`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Author: Claude Code (`claude-opus-5-5`). Round 3 = review cap.
- Prompt: `/tmp/ticket-kanban/design-r3.txt`; raw output `/tmp/ticket-kanban/design-r3.out`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] F6 tetap terbuka karena kegagalan penyimpanan audit dapat meninggalkan perubahan papan tanpa baris yang diwajibkan BR21. F5 memperbaiki pemicu GET dan penanganan respons, tetapi desain masih perlu membedakan respons 200 untuk kunjungan saat ini dari respons 200 yang tersimpan di cache. F14, F19, dan F20 sudah diperbaiki.

Findings:
- id: F5
  severity: medium
  rule: BR3, S05
  path: docs/modules/ticket/board/ui.md:49
  evidence: Desain memakai respons 200 untuk menampilkan tab, dan baris 174 menetapkan `staleTime` 30 detik. Jika seorang helper mendapat 200, lalu dicabut dari tiket dan membuka kembali detail saat cache masih segar, respons lama dapat menampilkan tab sebelum izin diperiksa lagi.
  fix: Paksa GET saat detail dibuka kembali. Gunakan respons 200 dari pemeriksaan kunjungan itu untuk menampilkan tab dan mengaktifkan `?tab=papan`.
- id: F6
  severity: medium
  rule: BR21, R002, S02
  path: docs/modules/ticket/board/api.md:108
  evidence: `README.md:193` mewajibkan baris audit untuk setiap perubahan. API memanggil `logActivity` setelah perubahan berhasil. Jika insert gagal, `activity-logger.ts:36–44` hanya mencatat kegagalan ke Winston. `r002-log-activity.ts:52–75` memeriksa panggilan di handler, sehingga kendala R002 yang disebut penulis valid dan kebutuhan BR21 tetap belum terpenuhi.
  fix: Tulis satu baris audit dalam transaksi perubahan papan melalui `logActivityForTransaction`. Dokumentasikan keputusan ARC untuk pengecualian R002 yang terbatas pada handler dengan audit transaksional.

Coverage: Delta DESIGN ronde 3 untuk commit `3e69beb17f734533b94b7b633b8f242fb4b890c8`, disposisi F5, F6, F14, F19, dan F20, serta rentang dokumen dan kode yang mendukung temuan.  
Limitations: SHA dan asal delta mengikuti informasi yang diberikan. Pemeriksaan bersifat statis. Plan di luar cakupan. Tidak ada tes yang dijalankan.

## Dispositions (author)

- F5 medium — accepted. The board query uses `refetchOnMount: "always"`, and the tab reads only a 200 fetched in this visit (`dataUpdatedAt` after the detail mount). File: ui.md → Tab "Papan", List loading mode.
- F6 medium — user decision (Q18, 2026-12-25): accept the repo pattern. BR21 now says the audit row is best effort after the commit; a failed insert keeps the change and the server log keeps the row data. No tooling change.

Open high or medium after r3: none. Per `review-loop.md` step 7 (Full), one fix-only round r4 checks the F5 fix and the BR21 text.

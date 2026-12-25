# CODE review be r2, slice S (source, contract, migration test, security file) — ticket-kanban

- Reviewed commit: `1c33bcd30066a46e505c6373452d278f95329f18`, delta `4422b233..1c33bcd3` (`/tmp/ticket-kanban/code/r2-S.diff`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Prompt: `/tmp/ticket-kanban/code/prompt-r2-S.txt`

## Reviewer reply (verbatim)

Verdict: APPROVED
Summary: [Certain] Tidak ada temuan high atau medium yang terbuka. Delta memperbaiki perilaku yang ditargetkan dan menyisakan tiga temuan low pada ekspor kontrak, detail validasi, dan bukti keamanan.

Findings:
- id: F1
  severity: low
  rule: H01
  path: packages/shared/src/ticket/board/board.schema.ts:82
  evidence: A-F5 menyatukan definisi skema, tetapi kontrak masih mengekspor pasangan `Create` dan `Rename` sebagai alias. H01 membatasi ekspor modul baru pada pasangan dasar.
  fix: Pindahkan pemakai ke `RequestTicketBoardColumnNameSchema` dan `RequestTicketBoardColumnNameDTO`. Hapus kedua pasangan alias.
- id: F2
  severity: low
  rule: H02
  path: packages/shared/src/ticket/board/board.schema.ts:33
  evidence: Penggantian `.max()` dengan `z.refine()` mengubah kode tiap isu panjang dari `too_big` menjadi `custom` dan menghilangkan metadata `maximum`. Validator meneruskan isu Zod ke `details` pada respons 422, sedangkan tes baru hanya memeriksa pesan.
  fix: Pertahankan hitungan code point eksplisit dan keluarkan isu `too_big` dengan metadata batas yang sama. Tambahkan asersi untuk kode dan batas.
- id: F3
  severity: low
  rule: T11
  path: docs/reviews/2026-12-25-ticket-kanban-be-security.md:100
  evidence: Tabel menyatakan karakter kontrol pada kartu memberi 422, padahal tes skema baris 157 menerima LF dan tab dalam catatan. Baris 88 juga menyatakan semua kegagalan berupa `AppError`, sementara layanan melempar kembali galat Prisma yang tidak dipetakan pada baris 304 dan 328.
  fix: Sebutkan karakter yang diuji dan hasilnya per field. Batasi klaim `AppError` pada galat bisnis yang dipetakan.

Coverage: Saya mencocokkan delapan disposisi dengan delta. Saya memeriksa batas Unicode dan fixture progres, timestamp setelah lock, pencocokan nama melalui `lower()` PostgreSQL, bukti keamanan, serta asersi posisi `-1` dan FK pembuat serta editor kartu.

Limitations: Review statis atas delta yang diberikan. Saya tidak menjalankan Git, tes, atau gate. Hasil tes race, Unicode PostgreSQL, dan mutation run mengacu pada bukti builder.

## Dispositions (orchestrator)

- Verdict APPROVED for slice S. Low findings fixed with the r3 batch (no extra round for lows):
- F1 low — accepted. BE moves its imports to `RequestTicketBoardColumnNameSchema`/`DTO`; then ARC removes the `Create`/`Rename` aliases.
- F2 low — accepted. ARC returns to `.max(n)`: zod 4.6.7 counts code points (builder probe, r1 A-F1 note), so the issue code stays `too_big` with its `maximum`; the non-BMP tests stay and assert the code.
- F3 low — accepted. BE corrects the security file rows (LF and tab allowed in notes; `AppError` claim limited to mapped business errors).

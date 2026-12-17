# DESIGN+PLAN review: bugfix/rev01-followups, round 2

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Stage: DESIGN+PLAN (round 2, diff 89bb1ef..73cf7a3).

## Reply of the reviewer (as received)

Verdict: CHANGES REQUESTED

Summary: **[Certain]** Empat temuan yang diterima dari ronde pertama sudah ditangani, dan alasan parsial untuk temuan 2 didukung oleh FK yang ada serta tidak adanya jalur hapus person di kode aplikasi. Namun, perubahan PRD membuat keterangan C1 di tabel “Known gaps” bertentangan dengan BR25 dan catatan jam uji yang baru.

Findings:

1. **severity: medium** — `docs/prd/frm-it-03-rev01.md:91`  
   C1 masih menyatakan `ticket_changes.created_at` memakai waktu database dan waktu riwayat PR-10 tetap waktu nyata. Ini bertentangan dengan BR25 dan catatan §3.3 yang menyebut baris riwayat baru memakai jam uji. Perbarui status dan uraian C1 agar sesuai dengan perubahan.

Coverage:

- **[Certain]** Membaca panduan review, diff ronde 2, putusan ronde 1, dan plan.
- **[Certain]** Memeriksa tindak lanjut kelima temuan ronde 1, termasuk aturan kompatibilitas riwayat lama, kriteria pengukuran indeks, dan verifikasi migrasi.
- **[Certain]** Memeriksa `schema.prisma:314,423` serta kode aplikasi untuk jalur penghapusan person.

Limitations:

- **[Certain]** Tidak mengubah file dan tidak menjalankan tes atau gate, sesuai instruksi.
- **[Certain]** Temuan hanya mencakup delta `89bb1ef..HEAD` dan temuan terbuka ronde 1.
## Dispositions

1. Accepted. The C1 row, the PR-10 note, and the DB-03 note of `docs/prd/frm-it-03-rev01.md` now say that new history rows take the business clock after this branch (BR25) and older rows keep the real clock.

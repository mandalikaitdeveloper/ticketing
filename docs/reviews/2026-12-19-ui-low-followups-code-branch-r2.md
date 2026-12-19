# CODE review branch r2 — ui-low-followups

- Reviewed commit: `a3d400ab1fdf3d7b6abb8291a1cce2459f7d0654` (delta from r1 `3cab4cd`, plus the r1 dispositions)
- Reviewer: codex-cli 0.179.0, `gpt-6-luna`, effort `medium`, `codex exec -s read-only`; coordinated by QA (Mikael)

## Reply

Verdict: REVISE  
Summary: [Certain] F1 dan F2 ronde pertama sudah ditangani dengan perubahan kode dan bukti yang dicatat. Delta ronde kedua menghapus pemeriksaan `mt-auto` sesuai disposisi F1, tetapi temuan F2 tentang nama aksesibel belum terselesaikan.

Findings:
- id: F1
  severity: medium
  rule: FU05
  path: apps/web/src/features/it-calendar/components/calendar-bar.tsx:39
  evidence: Bar menyusun nama aksesibel dari judul, PIC, dan jumlah helper melalui teks anak. Catatan ronde pertama menyatakan tes AC103 memeriksa nama tombol, tetapi diff ronde kedua tidak mengubah tes kalender. Saya tidak dapat memverifikasi tes atau kontrak yang dikutip karena isi file tersebut tidak tampil dalam pembacaan yang diizinkan.
  fix: Pastikan tes AC103 memeriksa nama aksesibel lengkap dan mengunci urutan “judul · PIC +N”. Jika tes itu tidak mencakup nama lengkap, tambahkan pemeriksaan tersebut.

Coverage: Membaca `AGENTS.md`, plan mini, catatan CODE ronde pertama beserta disposisinya, katalog F*, `DESIGN.md`, testing policy, checklist code review dan security review, serta delta ronde kedua.  
Limitations: Saya tidak dapat memastikan keseluruhan diff dan file-file berubah, karena pembacaan batch terpotong. Saya juga tidak membuka screenshot atau menjalankan tes, sesuai batasan read-only.
## Dispositions

- F1 (medium): rejected with counter-evidence; no code change. The reviewer could not open the test file. `apps/web/src/test/it-calendar/calendar-grid.test.tsx:89` asserts `getByRole("button", { name: /^Printer gudang · Rani Pratama \+2/ })`, and line 90 asserts `/^Scanner kantor · Rani Pratama(?! \+)/`. The anchored regex locks the order "title · PIC +N" of the accessible name. Both pass on `a3d400a` (`test:ui` 86 files, 749 tests).

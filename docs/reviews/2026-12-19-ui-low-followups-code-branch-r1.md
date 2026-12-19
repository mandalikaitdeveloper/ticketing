# CODE review branch r1 — ui-low-followups

- Reviewed commit: `3cab4cd968293a371fb853cb09d4f6d53368c894` (whole branch, diff from merge base `6d90415`)
- Reviewer: codex-cli 0.179.0, `gpt-6-luna`, effort `medium`, `codex exec -s read-only`; coordinated by QA (Mikael)
- Note: a first launch returned BLOCKED without reading files, because the prompt forbade shell reads. The prompt was fixed and the round ran again on the same commit; this is that reply.

## Reply

Verdict: REVISE  
Summary: [Certain] Ada temuan medium pada footer dialog yang mengubah tata letak semua dialog, dan pada nama aksesibel bar kalender. Pengujian chip menghapus pemeriksaan keyboard yang sebelumnya ada.

Findings:
- id: F1
  severity: medium
  rule: FU10
  path: apps/web/src/components/ui/dialog.tsx:156
  evidence: `DialogFooter` menambahkan `mt-auto` dan `sticky -bottom-6` ke setiap dialog. Dalam `DialogContent` yang juga memakai grid dan `gap-4`, `mt-auto` dapat mendorong footer ke bawah meski konten tidak perlu scroll; footer pendek lalu tampak jauh dari isi. Perubahan ini berlaku global, tetapi tidak ada pemeriksaan untuk dialog tanpa scroll atau caller yang memberi `className`.
  fix: Batasi perilaku sticky pada dialog yang perlu scroll, atau susun body sebagai area scroll terpisah. Periksa semua pemakaian `DialogFooter` dan `className` sebelum menerapkan kelas global.

- id: F2
  severity: medium
  rule: FU05
  path: apps/web/src/features/it-calendar/components/calendar-bar.tsx:39
  evidence: Saat PIC tidak ada, nama aksesibel memuat `title · –`. Sebelumnya `assigneeWithHelpers` menentukan teks PIC; sekarang fallback `–` ditambahkan tanpa bukti bahwa itu label yang dimaksud. Komentar menyebut urutan nama aksesibel, tetapi tes belum memeriksa nama lengkap untuk kasus tanpa PIC, sel sempit, atau variant `block`.
  fix: Pertahankan format label yang ditetapkan untuk kasus tanpa PIC dan uji nama aksesibel pada kondisi tersebut, sel sempit, serta kedua variant bar.

- id: F3
  severity: low
  rule: FQ02
  path: apps/web/src/test/components/form/multi-select.test.tsx:59
  evidence: Tes sebelumnya memeriksa bahwa tombol hapus dapat dijangkau dengan Tab dan Enter/Space. Perubahan menghapus tes Space dan pemeriksaan keyboard; tes baru hanya klik tombol serta memeriksa markup.
  fix: Tambahkan uji keyboard untuk tombol hapus, termasuk aktivasi dengan Space dan Enter.

Coverage: [Certain] Membaca `AGENTS.md`, plan mini, katalog F*, desain, testing policy, checklist review/security, diff, dan keenam berkas berubah termasuk tes. Meninjau panggilan dialog yang berubah melalui diff; bukti visual yang disebut dalam permintaan tidak dapat dibuka lewat shell yang diizinkan.

Limitations: Tidak menjalankan tes atau membuka screenshot karena permintaan membatasi akses pada pembacaan file dengan shell read-only.
## Dispositions

- F1 (medium): partly accepted. `mt-auto` has no effect (DialogContent has no fixed height) and is removed in `562ac60`. The layout risk is rejected with evidence: the short reject dialog (`reject-1280.png`, no scroll) keeps its normal spacing; sticky is a no-op without a scroll. The worker checked every `DialogFooter` caller: none sets its own margin or padding; `menu-search.tsx` (`p-0`) has no footer.
- F2 (medium): rejected as a defect, code simplified. The calendar contract makes `assignee` required (`packages/shared/src/it-calendar/it-calendar.schema.ts:62`, `.strict()`, not nullable), so the no-PIC case cannot occur. The dead fallback is removed in `562ac60`. The accessible name "title · PIC +N" stays covered by the AC103 test (`calendar-grid.test.tsx`, `getByRole("button", { name: ... })`); the block variant renders the same spans.
- F3 (low): accepted. `562ac60` adds a test: each remove button is a native `type="button"` with `tabIndex` 0 and takes focus. jsdom does not run the native Enter and Space activation, so the test checks the native button contract.

Affected tests after the fixes: `test:ui -- multi-select calendar assignment` 9 files, 128 tests passed; `tsc -p apps/web` exit 0.

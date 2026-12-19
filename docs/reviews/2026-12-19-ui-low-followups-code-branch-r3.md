# CODE review branch r3 — ui-low-followups

- Reviewed commit: `865e4e425f25fcdd35a4585bd44f985eaad3b1fa` (r2 record only since r2; the r2 disposition check)
- Reviewer: codex-cli 0.179.0, `gpt-6-luna`, effort `medium`, `codex exec -s read-only`; coordinated by QA (Mikael)

## Reply

Verdict: REVISE  
Summary: [Certain] DialogFooter kini sticky di semua dialog, termasuk dialog dengan konten pendek atau konten yang tidak dapat scroll. Efeknya perlu diperiksa pada seluruh pemakaian sebelum perubahan dinyatakan aman.  
 
Findings:
- id: F1
  severity: medium
  rule: FU10
  path: apps/web/src/components/ui/dialog.tsx
  evidence: Perubahan `DialogFooter` berlaku global. Footer sticky dengan margin negatif dan latar belakang dapat menutupi konten pada dialog pendek atau mengubah tata letak dialog tanpa scroll; belum ada bukti yang menunjukkan pemakaian lain tetap benar.
  fix: Tinjau setiap pemanggil `DialogFooter`, `DialogContent`, `ConfirmDialog`, dan `AlertDialog`. Batasi pola sticky pada dialog yang memang memerlukan footer tetap, atau pastikan ruang scroll dan tata letak konten aman.

Coverage: Membaca AGENTS.md, plan mini, aturan frontend, checklist review kode dan keamanan, DESIGN.md, testing policy, diff, serta tes kalender AC103. Tes tersebut masih menguji nama aksesibel lengkap, PIC tanpa helper, dan pemisahan teks `+N`; disposisi F1 r2 tidak saya tolak.  
Limitations: Tidak dapat menyelesaikan inspeksi seluruh file diff dan seluruh pemanggil dialog karena output pembacaan terpotong. Git juga gagal membuat cache sementara di `/tmp` dalam sandbox.
## Dispositions

- F1 (medium): accepted in part after a full caller check and browser evidence. The caller inventory has 23 `<DialogFooter>` uses (`/tmp/ui-low/footer-callers.txt`). Four pass a className: `calendar-summary-dialog.tsx` (`gap-2`), `clean-dialog.tsx` (`mt-2`), `dialog.confirm.tsx` (`gap-2 sm:gap-0`), `dialog.alert.tsx` (`sm:justify-end`); none sets padding, margin x, or position. Two `DialogContent` callers change the box: `calendar-summary-dialog.tsx` and `calendar-day-dialog.tsx` (`max-sm:h-dvh`). Browser at 390 px showed one real defect: the stretched grid rows of the full-height summary dialog put the new footer border mid-screen (the row stretch itself was already on `dev`, screenshot `calendar-summary-390-base.png`). `56d2424` gives both calendar dialogs `max-sm:grid-rows-[auto_1fr_auto]` and packs their lists with `content-start` (`calendar-summary-390-fix.png`). No overlap: ConfirmDialog (`confirm-discard-390.png`, `-1280.png`), the summary at 1280 (`calendar-summary-1280.png`), the reject dialog (`reject-1280.png`), and the assign dialog (`assign-*-390.png`, `-1280.png`) keep their content above the footer. A sticky element does not cover content when the dialog does not scroll. Limitation: the day dialog opens only from "+N lainnya" of the month grid, which a phone does not show, so its 390 px state was not seen.

Affected tests: `test:ui -- calendar` 6 files, 65 tests passed.

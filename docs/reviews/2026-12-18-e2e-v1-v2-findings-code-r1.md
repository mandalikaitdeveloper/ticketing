# CODE review r1 — E2E V1-V2 findings E1-E3

Reviewed commit: `8e4eadb` (branch `bugfix/e2e-v1-v2-findings`, base `origin/dev` `5931ff9`) · Reviewer: Codex CLI `gpt-6-luna`, effort medium, read-only · 2026-12-18

Verdict: REVISE.

## Dispositions

- **F1 (medium), security evidence format:** accepted. The file must use the `frontend-security-review` template and record the real `check:security` output in `Re-review:`.
- **F2 (low), dashboard deny wording:** accepted. The guard redirects to `/`, and `/` opens the home page of the keys.
- Open items left on purpose: the IT calendar staff filter (its contract has no email, and Requesters read it) and the workload table (not a picker). The reviewer agreed.

## Raw reply

Verdict: REVISE

Summary: [Certain] Perubahan E1–E3 pada kode dan dokumentasi umumnya sesuai keputusan. Namun bukti security tidak memakai format evidence yang diwajibkan dan tidak mencatat hasil scan; dashboard UI juga masih memiliki kontradiksi tentang akun tanpa key.

Findings:

- id: F1
  severity: medium
  rule: frontend-security-review evidence requirements
  path: `docs/reviews/2026-12-18-e2e-v1-v2-findings-security.md:1`
  evidence: File ini memakai heading `# Security review`, menyebut reviewer sebagai builder, dan `Re-review` hanya menyatakan output scan ada di laporan akhir. Format skill mewajibkan heading `# Frontend security evidence`, scope dalam bentuk yang ditentukan, dan output `check:security` di `Re-review`. Tanpa output itu, file belum memberi bukti bahwa gate lulus.
  fix: Sesuaikan label dan format evidence dengan template skill, lalu catat output scan aktual di `Re-review`.

- id: F2
  severity: low
  rule: konsistensi dokumen E1
  path: `docs/modules/ticket/dashboard/ui.md:76`
  evidence: Matriks permission masih menyebut akun “Requester + IT Staff presets” tanpa `dashboard:read` sebagai deny, tetapi keterangan di baris 83 menyatakan setiap deny mengarahkan ke `/`. Akun dengan kedua preset itu memiliki key, sehingga home page-nya `/ticket/assignment`; route guard mengarahkannya ke home tersebut, bukan ke `/`. Ini bertentangan dengan aturan redirect yang dirujuk di [rbac/ui.md](docs/modules/rbac/ui.md:160).
  fix: Perbarui kondisi deny pada matriks agar cocok dengan key `dashboard:read`, atau jelaskan tujuan redirect sebagai home page sesuai key pengguna.

Coverage:

- E1: Memeriksa aturan rbac `ui.md:160`, AC17 BR12 yang tidak berubah, dashboard dan summary README/UI, serta riwayat koreksi. Tidak menemukan teks “Akses Ditolak” yang tersisa sebagai perilaku route dashboard.
- E2: Memeriksa helper `personLabels`, kedua pemakai `useStaffOptions`, tes helper dan dialog, serta batas arsitektur. Helper berada di `src/lib` dan tidak mengimpor feature. Tes menguji label hasil, bukan sekadar tipe atau mock unit.
- E3: Memeriksa default locale calendar, penghapusan override date-picker, pemakaian locale date-fns untuk format, dan tes nama tombol aksesibilitas Indonesia.
- Picker kalender IT memakai kontrak `{id, name}` pada [calendar-filters.tsx](apps/web/src/features/it-calendar/components/calendar-filters.tsx:14). Membiarkan email di luar perubahan ini masuk akal karena perlu perubahan kontrak; workload table juga bukan picker.
- Meninjau security evidence dan perubahan Markdown. `git diff --check` tidak menunjukkan whitespace error.

Limitations: Saya tidak menjalankan test atau gate sesuai instruksi reviewer. Output scan security aktual tidak tersedia untuk diverifikasi.
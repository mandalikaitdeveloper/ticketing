# DESIGN review r2 — ticket-target-start

- Reviewed commit: `cc41a1f831a32b951b33442e236f4e1e3757cf37` (delta from `9ccc3cc`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`

## Reply

Verdict: REVISE  
Summary: [Certain] Bukti F7 mendukung keputusan memakai satu versi kontrak respons. Namun, desain keliru menjamin tab lama tetap berfungsi untuk penugasan pertama. F9 juga masih menyisakan dua arti untuk `null`.

Findings:

- id: F7  
  severity: medium  
  rule: H06, L034  
  path: docs/modules/ticket/assignment/api.md:167  
  evidence: Klien web lama dapat membaca field respons tambahan. Namun, tab lama tetap mengirim `POST /assign` tanpa `start_mode` dan menerima 422 menurut baris 163. `deploy.sh:67–70` memuat ulang proses server. Tab yang sudah terbuka tetap menjalankan JavaScript lama.  
  fix: Batasi klaim kompatibilitas pada pembacaan respons. Nyatakan bahwa pengguna harus memuat ulang tab lama sebelum penugasan pertama setelah deploy. Pertahankan satu versi kontrak respons.

- id: F9  
  severity: low  
  rule: H02, AC78–AC80  
  path: docs/architecture/0024-ticket-planned-start.md:35  
  evidence: Keputusan 2 sudah menolak `null` eksplisit. Namun, alasan penolakan alternatif pada baris 35 masih menyatakan bahwa `null` mempertahankan start saat edit.  
  fix: Nyatakan bahwa menghilangkan kedua field start mempertahankan nilai tersimpan saat edit. `planned_start_at: null` selalu ditolak.

Coverage: [Certain] Saya memeriksa seluruh delta DESIGN pada `cc41a1f831a32b951b33442e236f4e1e3757cf37`. F1–F6 sudah ditangani dalam desain, termasuk pengecualian Q10 dan respons 200 saat pencarian hari kerja mencapai batas. F8 sudah mencantumkan jalur penolakan. Untuk F7, saya mencocokkan inventaris respons dengan penggunaan `apiFetch` pada klien tiket dan urutan deploy. Kedua dokumen `it-calendar` tidak memiliki perubahan dalam delta.

Limitations: Disposisi F10 menempatkan koreksi contoh AC90 pada plan N6. Verifikasinya masih menunggu tahap PLAN. Sesuai lingkup DESIGN, saya tidak menjalankan tes, gate, atau deploy.
## Dispositions (ARC)

- F7 (medium) — accepted. api.md inventory now limits the compatibility claim to answers. It states the 422 for an old tab on assign and the reload after deploy. ADR 0024 Consequences says the same.
- F9 (low) — accepted. ADR 0024 Alternatives: absent keeps the stored start; `planned_start_at: null` is always refused.

# Review: ticket software types — PLAN r1

Reviewer: codex:gpt-6-luna, effort medium, `codex exec -s read-only` (roster answer 2026-12-18). Reviewed commit: 447df56. Author: claude:opus-5.5.

```text
Verdict: REVISE  
Summary: [Certain] Empat langkah pemindahan kategori belum aman untuk semua keadaan nama yang diizinkan. [Certain] Rencana juga tidak memberi tugas dan verifikasi eksplisit untuk seluruh kriteria penerimaan.

Findings:
- id: F1
  severity: high
  rule: BR43, AC75, AC77
  path: docs/modules/ticket/data.md:149-152
  evidence: Langkah 1 melewati rename `"Aplikasi"` bila `lower(name) = 'erp'` sudah ada. Langkah 2 mempertahankan ejaan dan ID baris yang bertabrakan; langkah 3 mengaktifkannya. Jika ada `erp` dan `Aplikasi`, sistem berakhir dengan kategori aktif `erp` dan kategori nonaktif `Aplikasi`, bukan kategori bernama `ERP` dengan tiket `Aplikasi` mengikuti rename. BR43/AC75 mensyaratkan rename, sementara langkah 4 menyatakan sisa `Aplikasi` dinonaktifkan.
  fix: Tetapkan hasil deterministik untuk konflik `Aplikasi` dan `ERP` dalam berbagai kapitalisasi, termasuk kategori yang digunakan tiket. Ubah desain dan AC agar aturan pemilihan, rename, serta status kedua baris jelas dan dapat diuji.

- id: F2
  severity: medium
  rule: feature-plan
  path: docs/plans/2026-12-18-ticket-software-types.md:391
  evidence: Tugas T1–T4 mencantumkan rentang AC, tetapi tidak menetapkan pemilik/verifikasi khusus untuk AC69 (label detail tiket lama), AC72 (riwayat perubahan tipe), atau AC76/AC78 (daftar kategori dan reaktivasi). T2 hanya menyebut AC74–AC78 dan uji migrasi; T4 hanya mencakup AC67, AC69, AC70. T5 tidak memberi verifikasi perilaku.
  fix: Petakan setiap AC dan AB ke tugas, pemilik, berkas uji, dan perintah verifikasi yang dapat dijalankan. Sertakan uji UI/API yang membuktikan AC69, AC72, AC76, dan AC78.

- id: F3
  severity: medium
  rule: H06
  path: docs/plans/2026-12-18-ticket-software-types.md:391
  evidence: T1 menggabungkan `ALTER TYPE ... ADD VALUE` dengan perubahan kategori dalam satu migrasi, tetapi verifikasi migrasi yang disebut hanya “migrate deploy”. Desain menyebut nilai enum baru tidak boleh digunakan dalam transaksi migrasi yang sama, namun tidak menetapkan verifikasi bahwa migrasi Prisma berjalan dalam transaksi yang sesuai atau tidak memakai nilai baru sebelum commit.
  fix: Nyatakan transaksi PostgreSQL yang dipakai Prisma untuk migrasi ini, dan tambahkan verifikasi migrasi pada PostgreSQL 14+ yang membuktikan enum baru dapat dipakai setelah migrasi berhasil.

Coverage: AGENTS.md; docs/product-context.md; bagian “Software request types and categories” pada docs/modules/ticket/README.md dan ui.md; perubahan ARC pada data.md, api.md, flow.md, assignment/api.md, assignment/flow.md, category/data.md, serta glossary; seluruh plan dan diff yang diberikan. Pemeriksaan sumber kode yang diwajibkan tidak selesai: keluaran diff terpotong sebelum pembacaan berkas sumber dan grep pemanggil menyeluruh.

Limitations: Tidak menjalankan tes atau gate, sesuai instruksi. Tidak membaca seluruh berkas sumber yang diwajibkan atau memverifikasi SQL migrasi terhadap PostgreSQL secara langsung.```

## Dispositions

| Finding | Disposition | Fix |
|---|---|---|
| F1 | accepted | data.md: five steps; step 2 moves the Aplikasi tickets to an existing ERP row; step 4 sets the canonical spelling (2948348) |
| F2 | accepted | plan: Verification per AC and AB table (2948348) |
| F3 | accepted | data.md and T1: implicit transaction of the script; cast and insert check after the deploy (2948348) |

Candidate lessons: none new (design gap found by review, fixed before code).

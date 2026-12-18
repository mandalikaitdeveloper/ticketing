# Review: ticket software types — code-migration-r1

Reviewer: codex:gpt-6-luna, effort medium, `codex exec -s read-only`. Reviewed commit: e8e64ee.

```text
Verdict: REVISE  
Summary: [Certain] Tes migration tidak mencakup beberapa start state yang diwajibkan. Ada juga kasus kategori ERP duplikat yang membuat data move gagal saat mempertahankan indeks unik tanpa membuktikan penanganannya.

Findings:
- id: F1
  severity: high
  rule: D01
  path: apps/api/prisma/migrations/20261218101400_category_software_list/migration.sql:8
  evidence: Jika IT Admin memiliki lebih dari satu baris yang namanya cocok `lower(name) = 'aplikasi'`—misalnya akibat pengubahan nama kategori—Step 1 mencoba mengganti semuanya menjadi `ERP`. Indeks unik `categories_name_lower_key` membuat UPDATE gagal. Tes hanya memeriksa satu baris `Aplikasi`.
  fix: Tentukan perilaku migrasi untuk beberapa baris yang cocok dan tambahkan tes start state tersebut. Pastikan setiap perubahan nama tetap memenuhi indeks unik.

- id: F2
  severity: medium
  rule: D01
  path: apps/api/src/test/migration/ticket-software-types.migration.test.ts:166
  evidence: Tes “a renamed and inactive Lainnya” mengubah kapitalisasi menjadi `LAINNYA`, tetapi tetap mempertahankan nama yang cocok tanpa memperhitungkan case. Tidak ada tes untuk nama yang benar-benar diubah, seperti `Lainnya` menjadi `Arsip`, atau untuk kategori IT Admin lain yang berbenturan dengan salah satu nama target. Kedua kondisi itu diwajibkan oleh cakupan review.
  fix: Tambahkan tes untuk `Lainnya` yang diganti nama serta kategori non-target bernama `POS`/`ERP`; pastikan hasilnya sesuai kebijakan migrasi yang ditetapkan.

- id: F3
  severity: medium
  rule: D13
  path: apps/api/src/test/migration/ticket-software-types.migration.test.ts:143
  evidence: Kasus ERP manual memeriksa tiket dan kategori setelah pemindahan, tetapi tidak membuktikan bahwa `version` dan `updated_at` tiket tidak berubah. Data.md menyatakan keduanya harus tetap sama pada edge case ini.
  fix: Simpan dan bandingkan `version` serta `updated_at` tiket sebelum dan sesudah migrasi.

Coverage: Diff; kedua migration SQL; `ticket-software-types.migration.test.ts`; kasus AC26 di `directory-tables.migration.test.ts`; kasus berubah di `ticket-holiday-category.migration.test.ts`; bagian yang diminta dari `docs/modules/ticket/data.md`; baris 60–80 migration referensi; bagian “Software request types and categories” di `docs/modules/ticket/README.md`.

Limitations: Tidak menjalankan tes atau gate sesuai instruksi.
```

## Dispositions

| Finding | Disposition | Evidence or fix |
|---|---|---|
| F1 | rejected | Two rows with `lower(name) = 'aplikasi'` cannot exist: the unique index `categories_name_lower_key` on `lower("name")` (`apps/api/prisma/migrations/20261216101635_ticket_roles_department/migration.sql:69`) refuses the second row. Step 1 updates at most one row |
| F2 | accepted in part | New case "a Lainnya renamed to another name stays as it is; the move adds a new active Lainnya". A non-target row named "POS" or "ERP" cannot exist: such a row is the target row by the same unique key; the hand-typed "pos" and "erp" cases cover it |
| F3 | rejected | `ticketState()` returns `category`, `version` and `updated_at`; the case asserts `toEqual({ ...before, category: "ERP" })` (`ticket-software-types.migration.test.ts`, "an 'erp' row typed by hand ..."), so a change of `version` or `updated_at` fails it |

Candidate lessons: none.

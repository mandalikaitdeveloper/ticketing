# Review: ticket-roles-department — DESIGN r1

Reviewed commit: `1a27e61` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-roles-department/review/design-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: **[Certain]** Ada beberapa temuan desain yang menghambat implementasi: role dari `is_system` tidak konsisten di semua alur, dan login tanpa key bertentangan dengan skenario 403 yang ditetapkan. Ada juga gap keamanan pada matriks izin UI dan ketidakcocokan alur transaksi dengan proses login yang ada.

Findings:
- id: F1
  severity: high
  rule: S01
  path: `/Users/mandalika/Documents/Mandalika/ticketing-ticket-roles-department/docs/modules/department/README.md:151`
  evidence: BR3 menyatakan pengguna tanpa satu dari tiga role key mendapat 403. Namun BR14 memberi akun `is_system` tanpa key role IT Admin, dan alur `GET /api/app/me` mengizinkannya. BR3 tidak mengecualikan `is_system`, sehingga aturan akses dan ujiannya saling bertentangan.
  fix: Tambahkan pengecualian `is_system` pada BR3 dan selaraskan AC6, AC32, tabel aktor, serta respons akses di API.

- id: F2
  severity: high
  rule: S01
  path: `/Users/mandalika/Documents/Mandalika/ticketing-ticket-roles-department/docs/modules/department/ui.md:46`
  evidence: Menu menampilkan Departemen untuk akun `is_system` tanpa key, tetapi permission yang dicantumkan adalah key IT Admin. Backend `requirePerm` memang melewatkan pemeriksaan untuk `is_system` (`apps/api/src/middleware/permission.ts:12`), sedangkan matriks izin mengecualikan akun itu (`ui.md:133`). Desain tidak menyatakan bahwa akun tersebut boleh membaca atau mengubah data departemen dan daftar orang.
  fix: Nyatakan secara eksplisit efek bypass pada endpoint dan matriks izin, atau tetapkan pembatasan server yang mengubah bypass tersebut.

- id: F3
  severity: high
  rule: D03
  path: `/Users/mandalika/Documents/Mandalika/ticketing-ticket-roles-department/docs/modules/department/flow.md:18`
  evidence: Desain menempatkan upsert direktori dan pembuatan session dalam satu `$transaction`, tetapi kode saat ini membuat session lewat `startSession` dengan operasi yang perlu ditinjau sebagai satu alur terhadap transaksi autentikasi (`apps/api/src/modules/auth/auth.service.ts:61`). Flow juga menyebut error direktori membatalkan session, tanpa menetapkan cara callback menangani error dan pembatalan transaksi. Implementasi yang tidak memasukkan seluruh operasi terkait ke transaksi dapat menghasilkan login tanpa baris direktori, bertentangan dengan BR4.
  fix: Tetapkan batas transaksi dan urutan operasi yang konkret untuk penulisan direktori, session, serta refresh token; pastikan semuanya commit atau rollback bersama.

- id: F4
  severity: medium
  rule: -
  path: `/Users/mandalika/Documents/Mandalika/ticketing-ticket-roles-department/docs/modules/department/README.md:211`
  evidence: AC32 menyatakan login pertama tanpa key berakhir dengan 403. Namun desain menyatakan callback tetap membuat session dan `/me` mengembalikan 200 dengan `role: null` (`api.md:20,34,38`). Tidak ada endpoint atau langkah yang menghasilkan 403 pada akhir callback.
  fix: Selaraskan AC32 dengan alur login tanpa key: tetapkan respons callback yang benar, atau ubah AC agar memeriksa 200 dari `/me` dan 403 hanya pada endpoint terlindungi.

- id: F5
  severity: medium
  rule: -
  path: `/Users/mandalika/Documents/Mandalika/ticketing-ticket-roles-department/docs/modules/department/README.md:199`
  evidence: AC20 mengandalkan tiket yang menyimpan nama orang setelah orang itu kehilangan key. `data.md` hanya mendeskripsikan FK `Person` dan tidak menetapkan snapshot nama pada tiket atau kebijakan referensial yang menjaga nama tersebut. BR13 menjanjikan nama lama tetap tersedia, tetapi tidak ada rancangan data untuk memenuhi janji itu.
  fix: Tetapkan di desain tiket apakah nama disalin sebagai snapshot atau Person dipertahankan oleh FK, lalu jelaskan konsekuensi perubahan nama dan penghapusan.

- id: F6
  severity: medium
  rule: -
  path: `/Users/mandalika/Documents/Mandalika/ticketing-ticket-roles-department/docs/modules/department/README.md:337`
  evidence: Bagian Ready menyatakan Ready stop harus ditanyakan kembali setelah perubahan BR7, BR13, dan kriteria terkait. Perubahan Q12 kemudian tercatat, tetapi dokumen tidak mencatat Ready ulang; hasil review menyatakan “Ready” masih berlaku.
  fix: Catat jawaban Ready ulang setelah Q12–Q16, atau tandai status Ready sebagai belum selesai sebelum perencanaan.

Coverage: Saya memeriksa konsistensi BR/AC, UI Elements terhadap API dan data, permission matrix, API, model data, strategi delete, konkurensi upsert, derivasi role, alur login, ADR, product context, indeks modul, serta aturan desain dan penulisan yang diberikan.
Limitations: Saya tidak menjalankan tes atau perintah tulis. File diff eksternal yang diberikan tidak dapat dipastikan sebagai bagian commit selain perubahan yang terlihat pada working tree; tinjauan kode bersifat baca saja.
## Dispositions (author)

All six findings accepted and fixed in `c5f5a3c`:

- F1: BR3 excludes `is_system` (BR14); Actors, AC6, AC32, and the `api.md` 403 row are aligned.
- F2: `ui.md` menu row and permission matrix name the `is_system` bypass (`permission.ts:12`); `api.md` gains "Access of an `is_system` account".
- F3: `flow.md` gives the transaction boundary: `recordLogin` and `ssoSession.create` with the nested refresh token in one `$transaction`; tokens, cookie, activity log, and redirect after commit; a failure rolls back and sets no cookie.
- F4: AC32 matches the design (session set, `/me` 200 with `role: null`, Akses Ditolak page, role endpoints 403, no person row).
- F5: `data.md` "Person row and later ticket tables": no delete in S1, later FK `onDelete: Restrict`, current name shown; AC20 verified in S2.
- F6: `Ready (re-confirmed): 2026-12-16, user` recorded under `## Ready`.

Result: REVISE at `1a27e61`; round 2 checks the fixes.

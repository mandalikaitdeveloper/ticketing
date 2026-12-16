# Review: ticket-roles-department — CODE be r1 (track be, tasks T7 to T14)

Reviewed commit: `dd3b4b7` (range `69203aa..dd3b4b7`, 24 files) · Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, `codex exec -s read-only` (user choice at the launch of this run, 2026-12-17)
Author: Claude Code (`claude-sonnet-5-5`) · Prompt: `/tmp/ticketing-waves/s1-be/spec-r1.txt` · Diff: `/tmp/ticketing-waves/s1-be/review-dd3b4b7.diff`
Round 1 of cap 5. The reply below is verbatim (the reviewer wrote it in Indonesian).

## Reply (verbatim)

Verdict: APPROVED

Summary: [Certain] Tidak ada temuan high atau medium. Ada satu celah tes low terhadap skenario N3; `src/lib/person-directory.ts` saya terima sebagai penggunaan `cross-module.md` row 1 yang disengaja.

Findings:
- id: F1
  severity: low
  rule: -
  path: apps/api/src/test/department/person/person.route.test.ts:74
  evidence: Tes `GET /api/app/persons` membuktikan akses `is_system` tanpa key. N3 pada plan T7–T14 meminta akses dengan dan tanpa key untuk ketiga endpoint; varian dengan key belum ada untuk endpoint ini.
  fix: Tambahkan tes `is_system` dengan key pada `GET /api/app/persons`.

Coverage:
- Idempotency: not found. Login memakai upsert; replay tidak membuat baris person atau department duplikat. PATCH berulang mempertahankan nilai yang sama dan menulis activity log baru; endpoint ini tidak memproses stok, uang, atau dokumen.
- Race conditions: not found. Tes AB4 dan AB6 menjalankan login paralel; AB5 memeriksa login lama tidak menimpa klaim baru. Skenario rename paralel berakhir dengan nilai terakhir, tanpa invariant yang dilanggar.
- N+1: not found. `listPersons` memakai satu query daftar, satu count, dan satu grouped query tiket; tes menghitung statement untuk banyak baris. `listDepartments` memakai daftar dan count.
- A01 Access control / API1 / API5 / API7: not found. Route daftar dan ubah memakai `requirePerm` eksplisit; `/me` membaca sesi sendiri. Tidak ada URL dari pengguna yang di-fetch. Tenant isolation n/a (S09).
- A02 Misconfiguration / API8: not found. Tidak ada perubahan env, CORS, atau security headers.
- A03 Supply chain: n/a. Tidak ada dependensi berubah.
- A04 Cryptography: n/a. Tidak ada token, hash, atau secret baru.
- A05 Injection: not found. SQL mentah memakai tagged template; input pencarian dan slug menggunakan filter Prisma.
- A06 Insecure design / API6: not found. Abuse cases yang wajib diuji tercakup; batas AB7 dan AB8 diterima di dokumen. Tidak ada alur sensitif yang perlu rate limit baru.
- A07 Authentication / API2: not found. Perubahan callback mempertahankan validasi kredensial SSO; tes menguji kegagalan credential dan transaksi login.
- A08 Data integrity: not found. Penulisan direktori dan sesi berada dalam transaksi; tes memeriksa rollback serta race upsert.
- A09 Logging and alerting: not found. PATCH menulis activity log setelah service berhasil; tidak ada secret baru pada log. Aturan alerting tidak berubah.
- A10 Exceptional conditions: not found. Slug tak dikenal menjadi `NotFoundError`; kegagalan login menggulung balik transaksi sesuai flow yang didokumentasikan.
- API3 Object properties: not found. Request memakai validasi schema; tes memeriksa response person tanpa `sub` atau daftar permission.
- API4 Resource consumption: found, accepted. `take` dan `search` dibatasi; indeks trigram tidak ada dan batas tabel kecil dicatat sebagai pengecualian S22.
- API9 Inventory: not found. Empat endpoint tercatat di `docs/modules/department/api.md`; pembaruan Postman milik ARC sesuai N10.
- API10 Third-party APIs: n/a. Perubahan ini tidak menambah panggilan outbound.

Saya memeriksa `AGENTS.md`, `CLAUDE.md`, `docs/product-context.md`, dokumen modul Department, plan T7–T14 dan N1–N9, semua file dalam diff, serta checklist backend code review, security review, dan auth. Saya menerima `src/lib/person-directory.ts`: helper menerima nilai dan transaction client, tidak mengimpor modul, dan membatasi diri pada penulisan direktori yang dibutuhkan lintas modul.

Limitations: Saya tidak menjalankan tes atau gate sesuai instruksi. Saya tidak meninjau `apps/web`, `packages/shared`, atau `apps/api/prisma`; semuanya di luar cakupan diff yang diminta.
## Dispositions

- F1 (low): accepted and fixed. `person.route.test.ts` now runs `is_system` with and without a key against `GET /api/app/persons` (N3). Low findings never start a new round (`review-loop.md` step 6), so the loop ends here with the verdict `APPROVED`.
- N8 (decision asked of the reviewer): `src/lib/person-directory.ts` is accepted as a deliberate use of `cross-module.md` row 1.

## Accepted risks

None open. The security evidence records F1 to F3 of the security review (blank ERP claims, no trigram index, slug in the activity text) as accepted.

## Candidate lessons

- None. The reviewer found no defect that needs a new rule.

# Review PLAN r1 — ticket-waiting-automation

Reviewed commit: b5b4ef9
Reviewer: Codex CLI, model gpt-6-luna, effort medium. Read-only. CODEX_HOME of Orca account 70a33276.

## Reviewer reply

Verdict: REVISE

Summary: [Certain] Tugas dan dependensi utama selaras dengan modul, dan semua AC1–AC35 serta BR1–BR24 memiliki jalur verifikasi. Satu verifikasi belum membuktikan seluruh cakupan jam bisnis BR22, sehingga beberapa jalur waktu dapat tetap memakai jam sistem.

Findings:
- id: F1
  severity: medium
  rule: BR22
  path: docs/plans/2026-12-16-ticket-waiting-automation.md:46
  evidence: T10 menyebut perubahan default `now` pada layanan S5, S6, S8, dan S9, tetapi tes hanya memanggil S5 proposal, pemeriksaan close S6, dan job target S9. BR22 juga mencakup T9/T10, perubahan prioritas dan penugasan S5, tanggal “today” S8, serta job S10. Pencarian `new Date()` tidak membuktikan tiap jalur memakai `businessNow()`.
  fix: Tambahkan kasus uji default jam bisnis untuk setiap kelompok layanan dan job BR22 yang menulis atau membandingkan waktu, termasuk T9/T10, perubahan prioritas, S8, serta job S10.

Coverage: AGENTS.md, CLAUDE.md, product-context.md; modul README, ui, api, data, flow, dan ADR 0021; seluruh tugas plan, ownership, dependensi, dan Execution Context; feature-plan SOP, workflow §5, §6.2, §6.3; team ownership dan hand-off; aturan backend/frontend yang dirujuk; skrip di kedua package.json; rencana S6 dan pelajaran L007, L024, L036, L067, L085, L105, L111, L115, L120, L121, L137, L148, L161. Pemeriksaan integritas/OWASP di bawah menilai cakupan yang direncanakan, bukan hasil implementasi.

### Coverage (owasp.md)
- Idempotency: not found: tidak ada POST stok, uang, atau dokumen; retry job memakai guard dan dedupe key (T13, T15).
- Race conditions: found: rencana memuat versi, row lock, guarded update, constraint, serta tes paralel/held-lock (T8, T13, T15).
- N+1: found: detail direncanakan memakai satu query, job memakai operasi set-based, dan FE memeriksa panggilan layanan (T11, T15, T20).
- A01 Access control / API1 / API5 / API7: found: gate, scope 404, dan actor diuji; tidak ada URL masukan pengguna yang diambil.
- A02 Misconfiguration / API8: found: body limit dan guard tahap/jam uji memiliki verifikasi.
- A03 Supply chain: n/a: tidak ada perubahan dependensi.
- A04 Cryptography: n/a: tidak ada perubahan kriptografi atau secret.
- A05 Injection: found: alasan dirender sebagai teks; SQL direncanakan memakai operasi terparameterisasi/tagged dan diperiksa lewat review.
- A06 Insecure design / API6: found: abuse cases, batas status, dan invariant tercakup; tidak ada alur sensitif berulang yang memerlukan limiter baru.
- A07 Authentication / API2: found: tes endpoint mencakup 401.
- A08 Data integrity: found: activity log, history, transaksi, dan constraint tercakup.
- A09 Logging and alerting: found: log peringatan jam uji direncanakan; alerting tidak memiliki aturan repositori.
- A10 Exceptional conditions: found: error stabil, kegagalan transaksi, retry, dan respons validasi tercakup.
- API3 Object properties: found: request strict dan nilai otoritatif berasal dari server.
- API4 Resource consumption: found: body limit, batch 500, serta batas operasi job direncanakan.
- API9 Inventory: found: route baru masuk dokumentasi API dan Postman; T26 memvalidasi Postman.
- API10 Third-party APIs: n/a: tidak ada API pihak ketiga baru.

Limitations: Tidak menjalankan tes atau gate, sesuai instruksi. Tidak memverifikasi hasil implementasi, keadaan runtime Redis/Postgres, atau commit S6 di origin; penilaian ini berdasarkan berkas rencana dan spesifikasi yang tersedia.
## Dispositions

- F1 (medium, T10 proves the business clock on three paths only): **accepted**. Fixed in b6ec2f7: T10 has one case per BR22 path of S5, S6, S8, and S9; T12, T13, and T15 each add a case without `now` for the S10 paths.

## Candidate lessons

- A background `codex exec` without `< /dev/null` waited on stdin for 16 minutes ("Reading additional input from stdin...") and never started. Close stdin on every background reviewer run.

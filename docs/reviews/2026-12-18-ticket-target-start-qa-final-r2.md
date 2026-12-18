# QA final review r2 — ticket-target-start

- Reviewed commit: `c22201babe2e3645636ee356aef61d286a01bc51` (delta from `58fe5fd`)
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`

## Reply

Verdict: APPROVED  
Summary: [Certain] F1–F4 dari ronde pertama sudah ditangani pada `c22201babe2e3645636ee356aef61d286a01bc51`. Bukti API mendukung hasil utama AC83 dan AB20. Dua temuan baru pada dokumentasi bukti berderajat rendah.

Findings:

- id: F1  
  severity: low  
  rule: AC83  
  path: docs/qa/2026-12-18-ticket-target-start.md:28  
  evidence: URL BB9 menulis `+07:00` secara literal. Parser query standar membaca `+` sebagai spasi, sehingga menyalin URL tersebut mengubah nilai `start_at`.  
  fix: Tulis offset sebagai `%2B07:00` agar URL dapat dipakai ulang.
- id: F2  
  severity: low  
  rule: AB20  
  path: docs/qa/2026-12-18-ticket-target-start.md:39  
  evidence: BB20 menyatakan petugas tetap sama. Transkrip hanya mencatat nama petugas sesudah penolakan. Versi, status, dan `planned_start_at` tercatat sebelum dan sesudah penolakan.  
  fix: Batasi hasil aktual pada ketiga nilai yang dapat dibandingkan, atau sertakan nilai petugas sebelum penolakan.

Coverage: [Certain] Saya mencocokkan SHA `58fe5fd` pada kedua baris ledger QA, hasil BB9 dan BB20, serta rujukan kode dan judul tes WB1 dan WB13. Q1–Q3 berstatus terbuka dengan tingkat rendah. Kesenjangan Postman tercatat sebagai catatan ruang lingkup.

Limitations: Saya memeriksa delta dan bukti yang diberikan secara statis. Sesuai instruksi, saya tidak menjalankan Git, tes, gate, atau permintaan API.
## Dispositions (QA)

- F1, F2 (low) — accepted and fixed in this record commit (QA report wording only).

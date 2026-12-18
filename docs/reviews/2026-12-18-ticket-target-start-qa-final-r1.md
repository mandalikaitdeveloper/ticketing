# QA final review r1 — ticket-target-start

- Reviewed commit: `58fe5fdfd44cf3482bea85b116697f93a87db698`
- Reviewer: Codex CLI 0.179.0, `gpt-6.2-astra`, effort `medium`, `codex exec -s read-only`; QA holder Mikael

## Reply

Verdict: REVISE  
Summary: [Certain] Semua AC, kasus penyalahgunaan, BR, dan Q10 memiliki baris QA. Dua temuan medium masih terbuka pada bukti QA. Persetujuan CODE r2 pada `4a38cd8` tetap berlaku.

Findings:

- id: F1  
  severity: medium  
  rule: `.agents/prompt-review.md` → Team mode  
  path: `docs/plans/2026-12-18-ticket-target-start.md:160`  
  evidence: Baris `self-review QA` hanya menyebut `this commit`. Empat posisi lain mencantumkan SHA sehingga pembaca dapat menentukan versi yang diperiksa.  
  fix: Pada pembaruan ledger berikutnya, cantumkan `58fe5fdfd44cf3482bea85b116697f93a87db698` sebagai commit yang memuat laporan dan self-review QA.

- id: F2  
  severity: medium  
  rule: `docs/qa/README.md` → Black box testing  
  path: `docs/qa/2026-12-18-ticket-target-start.md:16`  
  evidence: BB9 memanggil `suggestTarget` langsung. BB20 memanggil `changeTicketPriority` langsung. Keduanya membuktikan perilaku service, tetapi laporan memberi PASS black box tanpa observasi melalui UI atau API. BB22 hanya mencakup tampilan AC77–AC81.  
  fix: Lengkapi kasus yang hanya memiliki bukti internal dengan observasi melalui UI atau API. Catat input, hasil aktual, dan versi yang diuji. Pertahankan tes service sebagai bukti white box.

- id: F3  
  severity: low  
  rule: `docs/qa/README.md` → White box testing  
  path: `docs/qa/2026-12-18-ticket-target-start.md:47`  
  evidence: WB1 hanya mencantumkan nama berkas skema dan berkas tes. WB13 juga hanya mencantumkan berkas tes. Pembaca harus mencari sendiri judul yang membuktikan setiap cabang.  
  fix: Tambahkan nomor baris lokasi kode pada WB1 dan judul tes yang membuktikan setiap kondisi pada WB1 dan WB13.

- id: F4  
  severity: low  
  rule: `docs/qa/README.md` → Findings and result  
  path: `docs/qa/2026-12-18-ticket-target-start.md:77`  
  evidence: Q1–Q3 berstatus `accepted risk` tanpa rujukan persetujuan pengguna. Q4 memakai severity `info` dan status `recorded`, keduanya di luar pilihan laporan QA.  
  fix: Cantumkan bukti persetujuan pengguna untuk Q1–Q3 atau gunakan `open`. Pindahkan Q4 ke catatan ruang lingkup jika QA tidak menganggapnya temuan.

Coverage: [Certain] Ledger mencantumkan SA `48868d6`, ARC `14280f6`, BE `feb5281`, dan FE `35d2056`. Saya mencocokkan AC77–AC92, AB19–AB21, BR25–BR35, dan Q10 dengan laporan serta templat. Saya memeriksa judul dan assertion untuk BB2, BB4–BB9, BB14–BB15, dan BB18–BB20. Sampel mencakup lima jenis tiket, batas waktu, hari libur, respons usulan terlambat, konflik versi, dan penolakan 403. Catatan review sebelumnya tidak menyisakan temuan high atau medium. Saya tidak menemukan nilai kredensial atau tautan reset dalam bukti teks yang diperiksa.

Limitations: Pemeriksaan bersifat statis pada worktree yang diberikan. Saya tidak menjalankan Git, tes, atau gate. Saya memeriksa keberadaan berkas tangkapan layar tanpa memeriksa isinya.
## Dispositions (QA)

- F1 (medium) — accepted. The ledger rows qa and self-review QA name `58fe5fd`.
- F2 (medium) — accepted. BB9 and BB20 ran through the API at `4a38cd8` (output `/tmp/target-start/visual/bb-api.txt`); the report records input, result, and version.
- F3 (low) — accepted. WB1 and WB13 name lines and test titles.
- F4 (low) — accepted. Q1–Q3 are `open (low)` for the user at the end stop; the Postman gap is a scope note.

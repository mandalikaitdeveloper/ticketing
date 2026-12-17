# Independent self-check: bugfix/rev01-gaps-c5-c10

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new sessions. Launched by the orchestrator. Not a QA report; no QA sign-off.

## Round 1 on f86b054 (QA-style, whole branch)

Disposition (orchestrator): F1, F2 (medium, web consumers) rejected: `origin/main` `apps/web/src/features` holds only activity-log, auth, integration-client, me; the FE slices build the screens from `ticket/ui.md` and `notification/ui.md`. F3, F4, F5 (low) accepted, fixed in d02268d.

**[Certain]** Review read-only selesai. Temuan utama: perubahan menambah kontrak untuk UI, tetapi diff tidak menyertakan implementasi konsumen web untuk mengunci edit Requester atau menampilkan level prioritas baru.

| ID | Severity | Path:line | Rule atau AC | Evidence | Concrete fix |
|---|---|---|---|---|---|
| F1 | medium | [docs/modules/ticket/ui.md](/Users/mandalika/orca/workspaces/ticketing/frm-gaps-c5-c10/docs/modules/ticket/ui.md:168) | C9, BR33, AC64–65 | Dokumen menyatakan field Jenis Permintaan dan Kategori dinonaktifkan saat `type_category_locked`, tetapi tidak ada implementasi atau test web dalam diff. Tidak ditemukan konsumen `type_category_locked` di `apps/web`. Form masih perlu mencegah perubahan melalui UI dan menangani 409. | Implementasikan penguncian field, helper text, serta respons 409 dan reload pada form web; tambahkan test konsumen. |
| F2 | medium | [docs/modules/notification/ui.md](/Users/mandalika/orca/workspaces/ticketing/frm-gaps-c5-c10/docs/modules/notification/ui.md:92) | C7, BR23, AC41 | Kontrak UI menetapkan teks “turun menjadi {prioritas}”, tetapi diff tidak mengubah renderer notifikasi web. Tidak ditemukan konsumen `priority` atau renderer `priority_dropped` di `apps/web`. | Implementasikan teks berdasarkan label prioritas baru, termasuk fallback untuk `priority: null`; tambahkan test renderer. |
| F3 | low | [docs/modules/ticket/README.md](/Users/mandalika/orca/workspaces/ticketing/frm-gaps-c5-c10/docs/modules/ticket/README.md:197) | BR33, AC64–65 | QA scope masih menyebut AC1–AC63 dan BR1–BR32, sehingga mengecualikan aturan dan kriteria baru yang sama README tandai `implemented`. | Perbarui QA scope menjadi AC1–AC65 dan BR1–BR33. |
| F4 | low | [docs/modules/department/README.md](/Users/mandalika/orca/workspaces/ticketing/frm-gaps-c5-c10/docs/modules/department/README.md:181) | C5, BR23, AC33 | AC33 menguji perubahan `/me`, tetapi QA scope department masih berhenti di AC32. | Perbarui QA scope department agar mencakup AC33. |
| F5 | low | [docs/modules/notification/README.md](/Users/mandalika/orca/workspaces/ticketing/frm-gaps-c5-c10/docs/modules/notification/README.md:195) | C7, BR23, AC41 | README menambah BR23 dan AC41, tetapi QA scope masih mencantumkan AC1–AC40 dan BR1–BR22. | Perbarui QA scope menjadi AC1–AC41 dan BR1–BR23. |

**[Certain]** Predicate C10 konsisten pada `targetMark`, kalender, SQL dashboard dan counter, serta job notifikasi: status yang memenuhi `TICKET_LATE_STATUSES` dan `target_at < now`. Test integrasi mencakup target sama dengan `now`, satu milidetik sebelum, dan satu milidetik sesudah. Target sama tidak dianggap terlambat.

**[Certain]** Jalur API C9 memeriksa riwayat `reclassified` di dalam transaksi setelah mengunci tiket dan memeriksa versi. Perubahan type/category ditolak dengan 409 `TYPE_CATEGORY_LOCKED`; nilai yang sama lolos. Test juga mencakup perubahan tanpa nilai oleh Admin. Migration C7 melakukan backfill dari baris history yang cocok, mempertahankan `NULL` untuk baris tanpa history, dan CHECK hanya melarang prioritas pada tipe notifikasi lain. C5 memakai nama departemen dengan fallback ke slug ERP, serta mempertahankan `null` tanpa division.

Verdict: CHANGES_REQUESTED

## Round 2 on d02268d (delta f86b054..d02268d)

| ID | Severity | Path:line | Evidence | Fix |
|---|---|---|---|---|
| — | — | — | F3–F5 kini mencakup QA scope yang dinyatakan dalam self-check. Baris UI tiket menyebut `type_category_locked` sebagai boolean required, endpoint terkait, field yang dinonaktifkan, kode 409 `TYPE_CATEGORY_LOCKED`, dan perilaku dialog. Baris notifikasi menyebut `priority`, label tiap level, dan fallback untuk nilai null atau tak dikenal. `origin/main` hanya memuat fitur `activity-log`, `auth`, `integration-client`, dan `me` di `apps/web/src/features`, sesuai alasan penolakan F1–F2. | — |

Verdict: APPROVED

After d02268d the branch only merged origin/main (f7398cf, PRD 3.4 conflict resolved by the orchestrator). Local run on f7398cf: API test 2568 pass, 0 fail; test:migration 165 pass; API gate exit 0; check-parity --strict exit 0.

# CODE review: bugfix/rev01-followups, commit 24ee93e, round 2

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Launched by the orchestrator (main session of Mikael). Stage: CODE delta and independent QA-style self-check (whole branch). This is not a QA report and carries no QA sign-off.
Reason: commits after round 1 (`2d68715`) changed module docs and the PRD (`git diff 2d68715 24ee93e`), so the patch-id of the head differs from round 1 (POLICY → Manual merge rule).
Spec: trace every path of decisions #1, #2, #3, #7, #8; every `ticket_changes` writer; every attachment create path; the delete IDOR; tests that fail on revert.
Limitations: read-only; the reviewer ran no test. CI on `24ee93e` is green (`ci-ok`, `backend-integration`, `backend-migration`, `frontend-ui`).

## Disposition (orchestrator)

| ID | Severity | Disposition |
|---|---|---|
| F1 | low | Accepted. Moved to `bugfix/ticket-history-clock-uploader` (QA finding Q5 of `docs/qa/2026-12-17-frm-audit-gaps.md` asks for the same list in ADR 0021). |
| F2 | low | Accepted. Moved to the same branch, which edits these module docs for C4 and Q5. |

No high or medium finding. The two low findings are docs only and have an owner branch. Merge decision: the user, 2026-12-17 ("merge everything until clear"), POLICY override for the missing QA sign-off (Standard tier, team mode) recorded in the PR.

## Reply of the reviewer (as received)

[Certain] Verdict: CHANGES_REQUESTED

| ID | Keparahan | Path:baris | Aturan / AC | Bukti | Perbaikan |
|---|---|---|---|---|---|
| F1 | low | [docs/architecture/0021-ticket-waiting-automation.md:64](</Users/mandalika/orca/workspaces/ticketing/BE-Refactory/docs/architecture/0021-ticket-waiting-automation.md:64>) | ADR 0021, keputusan #1 | Amendemen menyebut default `created_at`, sesi, token, rate limit, dan tautan memakai jam nyata. Namun tidak menyebut pengecualian yang diminta: `reply.deleted_at`, `notification.seen_at/read_at`, retensi, pembersihan lampiran, dan `link.expires_at`. | Sebutkan pengecualian tersebut secara eksplisit agar pembaca tidak menganggap semua timestamp lain mengikuti jam bisnis. |
| F2 | low | [docs/modules/ticket/automation/README.md:3](</Users/mandalika/orca/workspaces/ticketing/BE-Refactory/docs/modules/ticket/automation/README.md:3>); [docs/modules/ticket/reply/README.md:3](</Users/mandalika/orca/workspaces/ticket/BE-Refactory/docs/modules/ticket/reply/README.md:3>); [docs/prd/README.md:58](</Users/mandalika/orca/workspaces/ticketing/BE-Refactory/docs/prd/README.md:58>) | Status dokumentasi | Kode dan aturan BR25/BR31 ditandai `implemented`, tetapi status modul automation masih `planned`, modul reply masih `contract-locked`, dan baris PRD S10 masih `contract-locked`. Status tersebut tidak mencerminkan implementasi yang ada. | Perbarui status modul dan baris PRD mengikuti status implementasi yang sebenarnya. |

**Cakupan yang diperiksa**

- **[Certain] Business clock:** 14 pemanggilan `ticketChange.create` dan satu `createMany` di jalur layanan/job semuanya menetapkan `created_at` dari `businessNow()` atau `now` berbasis jam bisnis. Tidak ditemukan writer SQL mentah atau penulis lain di kode layanan. Calendar dan dashboard membaca timestamp riwayat; tes mencakup baris `assigned`/`started`, kartu respons pertama, kalender, serta baris lama. PR-10 mengembalikan waktu riwayat yang tersimpan.
- **[Certain] Uploader:** migrasi melakukan backfill dari pengirim balasan atau Requester untuk tiket tanpa balasan, menghentikan migrasi dengan hitungan jika masih ada nilai kosong, lalu menetapkan `NOT NULL`, FK `RESTRICT`, dan indeks. Ketiga jalur unggah memakai ID person dari sesi. Penghapusan membatasi query dengan `uploader_id` dan tiket yang dikunci; unggahan orang lain mendapat 404. Tes migrasi memeriksa backfill, nilai kosong, FK, indeks, dan nullability.
- **[Certain] Indeks:** migrasi menambahkan satu indeks `(status, updated_at)`. Pengukuran yang dicatat menunjukkan Admin `in_progress` membaik dari 5.689 ms ke 0.076 ms; tidak terlihat indeks duplikat pada pasangan kolom tersebut.
- **[Certain] `NODE_ENV`:** tidak ada default; API dan worker mengimpor konfigurasi yang sama. `.env.example`, skrip tes, dan CI menetapkan nilainya. Guard melewati pemeriksaan origin untuk `development` dan `test`; CORS mengizinkan origin apa pun hanya pada `development`, sedangkan `test` dan `production` memakai allowlist.
- **[Certain] LG-07:** teks “ERP tidak dapat dihubungi…” sesuai di label dan tes.
- **[Certain] Tes:** tes yang diperiksa tidak memakai `.skip`/`.only` atau assertion yang tampak dilemahkan. Tes unggah dan penghapusan memeriksa uploader nyata, bukan sekadar tipe atau mock fungsi yang diuji.

**Batasan:** `docs/qa/2026-12-17-frm-audit-gaps.md` tidak tersedia pada HEAD maupun working tree, jadi Q1 tidak dapat saya baca langsung. Saya memakai pola audit semua jalur writer dan jalur unggah untuk mencari celah serupa.
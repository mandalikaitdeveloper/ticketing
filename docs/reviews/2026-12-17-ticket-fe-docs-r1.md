# DESIGN review r1 — navigation.md rewrite and ui.md corrections (docs only)

Reviewed commit: 944439c. Branch `feature/ticket-fe`.
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (roster answer of the dispatch).
Author: Claude Code (Sonnet 5.5), acting for the SA and ARC positions for this task only (dispatch 4 of the orchestrator; the FE holder also holds SA and ARC, `bun run team:whoami`).
Scope written: `docs/modules/navigation.md`, and small corrections in `docs/modules/{auth,department,it-calendar,notification,rbac}/ui.md` and `docs/modules/ticket/{ui,dashboard/ui,assignment/ui}.md`. No code and no other doc changed.
Which rows bind (L199): `navigation.md` tables "Destinations", "Counters", and "Home page" bind to the code. In the ui.md files, only the changed rows were under review. The role-preset columns of the S1 permission matrices describe key presets and stay.

## Slices and verdicts

| Slice | Content | Verdict |
|---|---|---|
| 1 | `navigation.md` (new text, one file) | REVISE: F1 medium, F2 to F6 low |
| 2 | the nine small ui.md corrections | REVISE: F1, F2, F3 medium |

### Dispositions

- **Slice 1 F1 (medium): the `is_system` claim covered the user menu. Accepted.** The paragraph now limits the claim to the sidebar and states the user menu rule ("Profil" and "Keluar" always show; "Buka ERP" needs a valid `erp_web_url`).
- **Slice 1 F2 to F6 (low): sentences over 25 words. Accepted.** Split in `navigation.md` (status, binding rows, purpose, visibility).
- **Slice 2 F1 (auth/ui.md), F2 (department/ui.md), F3 (ticket/assignment/ui.md) (medium): old role-based flow statements remained near the changed rows. Accepted for the flow statements, the diagram labels, and one matrix row.** Fixed: auth flow text and diagram label and the home-page matrix row; department entry text, diagram, route-table rows, Dashboard section title, and the Akses Ditolak sentence; assignment screen-flow sentence. Not changed: the role-preset columns of the matrices (Requester, IT Staff, IT Admin), which describe presets of keys.

## Round 2

Delta `944439c..cfa7635` (4 files). Verdict **APPROVED**, zero findings. The record is `docs/reviews/2026-12-17-ticket-fe-docs-r2.md`.

## Doc against built screen: what was fixed

Fixed in the docs, each checked against the code by the author:

| Doc | Fix |
|---|---|
| `rbac/ui.md` | route `/ticket/assignments` to `/ticket/assignment` (browser QA F10); the home resolver is implemented |
| `navigation.md` | rewritten for the current sidebar (groups, order, keys, `except`, counters, home rules, user menu) |
| `it-calendar/ui.md` | the permission is `ticketing:calendar:read`, not "three role keys"; status implemented |
| `notification/ui.md` | the bell permission is `ticketing:notification:read`, not "three role keys or `is_system`" |
| `department/ui.md` | the Dashboard has no role line (`/me` has no `role`); the Akses Ditolak text matches the code and `rbac/ui.md`; the role-based flow statements follow the keys |
| `auth/ui.md` | route files under `app/(auth)/auth/`; the greeting is fixed text without the session `name`; the home page follows the keys |
| `ticket/dashboard/ui.md` | "Lihat antrean" shows only when the late count is above 0 |
| `ticket/ui.md` | the Riwayat pager text |
| `ticket/assignment/ui.md` | Batal and Simpan of the target default stay disabled until a value changes; the IT Admin entry follows `ticket:read-all` |

Left for the owner of the README of those modules: the AC rows AC1 to AC5 and AC22 of `department/README.md` still name the role line.

## Doc against built screen: code mismatches, reported and not fixed

The doc is the binding text; the screen differs. These need a decision (fix the code, or change the doc). Items marked **checked** were read in the code by the author. Items marked **reported** come from a read-only comparison agent and were not re-checked.

| # | Screen | Doc says | Code does | Status |
|---|---|---|---|---|
| 1 | Penugasan dialogs | `assignment/ui.md:137` title "Tugaskan TKT-n"; `:161` "Alihkan TKT-n"; `:200` "Ubah Prioritas dan Target" | `assignment-dialog.tsx:27-29,135`: "Tugaskan Tiket TKT-n", "Alihkan Tiket TKT-n", "Ubah Prioritas dan Target TKT-n" | checked |
| 2 | Ticket detail header | `ticket/ui.md:141` h1 holds the number and the title | `ticket-detail-page.tsx:136-138`: the number is a `<p>` above the h1; the h1 holds only the title | checked |
| 3 | Category list | `category/ui.md:150` only the tab "Nonaktif" shows the empty text | `category/components/index.tsx:89-92` shows it for an empty list on any tab (not reachable by BR6) | checked |
| 4 | Reject dialog | `assignment/ui.md:182` "Tolak tiket TKT-n?" | `reject-dialog.tsx:39` "Tolak Tiket TKT-n?" | reported |
| 5 | Assign dialog | field "Target Selesai" and a helper "Waktu WIB. Usulan dihitung dari prioritas. Anda bebas mengubahnya." (`assignment/ui.md:140-141`) | legend "Target Selesai (WIB)", labels "Tanggal target" and "Jam target", no such helper; the load-failure text is "Usulan tidak dapat dimuat. Isi target sendiri." (doc: "Usulan target tidak dapat dimuat…") | reported |
| 6 | Assign dialog, staff field | "Staf IT tidak dapat dimuat. Coba lagi." in the field, "Memuat..." while loading | "Staf IT tidak dapat dimuat." plus a separate "Coba lagi" link; the loading text is the select spinner | reported |
| 7 | Buat Tiket, Kategori field | loading "Memuat..."; error "Kategori tidak dapat dimuat. Coba lagi." (`ticket/ui.md:279`) | spinner and placeholder "Pilih kategori"; text "Kategori tidak dapat dimuat." with a separate "Coba lagi" button | reported |
| 8 | Buat Tiket | title block only | a back link "Tiket Saya" above the h1 (`ticket-create-page.tsx:89`) | reported |
| 9 | Ticket detail, key facts | group "Tiket" (`ticket/ui.md:145`) | h2 "Informasi Tiket" (`ticket-detail-page.tsx:170`) | reported |
| 10 | Ticket list, filters | filter names "Status" and "Jenis Permintaan" | the select labels are "Semua status" and "Semua jenis permintaan" (`components/index.tsx:69,71`) | reported |
| 11 | Dasbor IT, Muat Ulang | busy: "the button shows a spinner" (`dashboard/ui.md:100`) | the button is disabled and shows "Memuat..." (`dashboard-page.tsx:25-32`) | reported |
| 12 | History row labels | work: "Mulai Diproses", "Info Diminta", "Dijawab Pemohon", "Ditandai Selesai", "Masih Bermasalah"; automation: "Prioritas Turun", "Ditutup Tanpa Tanggapan"; reply: "Balasan" | `ticket.labels.ts:33,48-55`: "Mulai diproses", "Informasi diminta", "Informasi diterima", "Selesai", "Dibuka kembali", "Prioritas turun otomatis", "Ditutup tanpa tanggapan", "Dibalas" | reported |
| 13 | Reply composer | helper "Opsional. Maksimal 3 file, 5 MB per file. Format PDF, JPG, PNG, atau TXT." | "Seret file ke sini atau pilih file. Maksimal 3 file PDF, JPG, PNG, atau TXT, 5 MB per file." (`ticket-attachments-field.tsx:14`) | reported |
| 14 | Reply delete dialogs | order: "... Tindakan ini tidak bisa dibatalkan. Tanda "Balasan dihapus" tetap terlihat." | the "tetap terlihat" sentence comes first, the marker has no quotes (`reply-delete-dialog.tsx:21-25`) | reported |
| 15 | Category dialogs | the helper texts sit under their fields | the same texts sit under the dialog title (`DialogDescription`) | reported |
| 16 | Holiday add dialog | the picker opens at the selected year; focus starts in Tanggal Mulai | no year prop on the picker, no explicit focus | reported (Radix may focus the first field by default: not checked) |
| 17 | Department rename dialog | focus starts in Nama Departemen | no explicit `autoFocus` | reported (same note) |
| 18 | IT calendar summary dialog | the row "Nomor, Prioritas, Lewat Target" | the visible row label is "Tiket"; "Buka Tiket" is a plain `<a href>` (full page load) and also needs `detail` | reported |

Checked and found equal (author or agents): all other rows of the Elements tables of category, holiday, department, auth, rbac, it-calendar, notification, the ticket list, create, detail, edit and cancel dialogs, the sidebar counters, the four dashboard cards, the Penugasan queue, the Antrean Saya worklist and its dialogs, and the target default screen.

Not claimed as a mismatch: the Ubah and Batalkan buttons of the detail. The doc itself says they show when `allowed_actions` holds the action (`ticket/ui.md:140`), and the code does that.

## Candidate lessons

- An old doc that was written before a permission model change keeps the old actors in its flow text even after the tables are updated. Grep the whole file for the old term when you fix one row. (`role key`, `role line`)
- A review spec that says "grep the file for the old term" makes the reviewer report old text outside the diff. That was useful here, because the old text was wrong. Say it on purpose.

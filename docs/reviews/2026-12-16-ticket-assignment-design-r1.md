# Review: ticket-assignment — DESIGN r1

Reviewed commit: `d154e02` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-assignment/review/design-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Desain sudah mencakup kebutuhan utama, tetapi beberapa kontradiksi memengaruhi perilaku validator, akses `is_system`, dan validitas data. ADR 0015 ada di working tree, tetapi tidak termasuk commit `d154e02`.

Findings:
- id: F1
  severity: high
  rule: D12
  path: docs/modules/ticket/assignment/flow.md:55
  evidence: Aksi `change_type` hanya berlaku untuk tiket `new` tanpa assignee. Namun BR14 dan UI change-type dialog mensyaratkan `new`, sementara screen hanya menyebut “no assignee” di dialog; `allowed_actions` tidak cukup untuk mengatur kondisi dialog. Lebih penting, flow menetapkan syarat berbeda dari menu permission yang mengklaim `change_type` berlaku hanya untuk tiket baru tanpa assignee. Kontradiksi ini perlu diselesaikan eksplisit terhadap A3, yang mendefinisikan kedua syarat.
  fix: Tegaskan di flow, `allowed_actions`, dan semua elemen UI bahwa `change_type` hanya tersedia untuk `new` tanpa assignee; cantumkan kedua syarat di label aksi/menu.

- id: F2
  severity: high
  rule: S01, S05
  path: docs/modules/ticket/assignment/api.md:15
  evidence: `GET /tickets`, `POST /tickets`, `PATCH /tickets/:number`, dan `POST /tickets/:number/cancel` tetap memakai Requester gate. `is_system` lolos `requirePerm` tetapi ditolak oleh `requireRole("requester")`, sehingga matriks UI yang menyatakan akun itu tidak dapat bertindak sebagai Requester tidak menjamin jawaban yang direncanakan: hasilnya bisa 403 sebelum scope check. Desain perlu menyatakan dan menguji gate ini sebagai pengecualian eksplisit bagi `is_system`, selaras dengan Q4c.
  fix: Jelaskan bahwa `is_system` ditolak oleh role gate pada semua endpoint Requester, dan tetapkan hasil 403 pada matriks serta AC untuk seluruh endpoint tersebut.

- id: F3
  severity: high
  rule: D13
  path: docs/modules/ticket/assignment/data.md:39
  evidence: CHECK mengharuskan `assignee_id`, `priority`, dan `target_at` selalu diisi bersama. Tetapi BR13/AC41 dan UI mengizinkan perubahan prioritas pada tiket `waiting_requester` tanpa perubahan target, sedangkan jalur S2/S6 dapat memiliki tiket assigned tanpa target (tidak ada bukti invariant yang mengisi target pada setiap status). Dalam skenario itu, update gagal di database.
  fix: Selaraskan invariant dengan aturan bisnis: izinkan target nullable untuk tiket assigned, atau wajibkan target sebelum tiket dapat berada pada status yang relevan; dokumentasikan jalur transisinya.

- id: F4
  severity: medium
  rule: H06
  path: docs/modules/ticket/assignment/api.md:116
  evidence: Tabel menyebut “Add 9 endpoints”, tetapi merinci satu queue, satu proposal, tiga aksi, dua aksi perubahan, dan dua default-target = 9; hitungan benar. Namun tabel tidak memasukkan `GET /persons` sebagai perubahan kontrak S1, walau endpoint tersebut berubah dan diklaim bagian kontrak S5 di baris 119. Perubahan kontrak lintas-slice tidak tercatat sebagai bagian dari baris pertama.
  fix: Tambahkan perubahan `GET /persons` dan `open_tickets` sebagai entri kontrak tersendiri dengan pemilik S1 dan kompatibilitasnya.

- id: F5
  severity: medium
  rule: D12
  path: docs/modules/ticket/assignment/flow.md:59
  evidence: Jika request `reassign` membawa `target_at` saat status `waiting_requester`, validator `change_target` menolak request, walaupun `reassign` sendiri diizinkan. UI menyatakan target read-only pada status tersebut, tetapi spesifikasi request reassign tetap mengizinkan `target_at` opsional tanpa aturan penolakan ketika field itu dikirim.
  fix: Nyatakan bahwa `target_at` yang dikirim saat `waiting_requester` menghasilkan 409, atau abaikan/larang field itu di schema sesuai kontrak yang dipilih.

- id: F6
  severity: low
  rule: -
  path: docs/modules/ticket/assignment/README.md:350
  evidence: Coverage C7 menyebut urutan tab “Sudah Ditugaskan” masih terbuka, tetapi D3 sudah dijawab dan UI/API menetapkan urutan perubahan terbaru lebih dulu.
  fix: Perbarui C7 agar mencatat D3 sebagai keputusan tertutup.

Coverage: [Certain] Saya membandingkan requirements dan AC dengan UI, API, flow, data, SOP decisions, Delta module-level, ADR 0015, aturan desain, kontrak S2, dan implikasi jawaban pengguna. Saya juga memeriksa contoh kalender pada ADR terhadap AC waktu yang tercantum.  
Limitations: Saya tidak menjalankan tes atau perintah yang menulis file, sesuai batas review. `git show` menyatakan ADR 0015 tidak ada dalam commit target, walau file tersedia di working tree.

## Dispositions (author)

Fixed in `c5eaf17`:

- F1 accepted: `change_type` is available only for status `new` AND no assignee, stated in `flow.md:55,59`, `api.md:39-40`, `ui.md:122`, BR14 (`README.md:158`).
- F2 accepted: an `is_system` account gets 403 from `requireRole("requester")` on every Requester endpoint, before any scope check (`api.md:19-20`, `ui.md:276`, AC68 extended in place).
- F3 rejected: assign (T6) sets assignee, priority, and target together; no S5 action clears any of them; `change_priority` keeps `target_at`; a rejected ticket keeps all three (A9); an unassigned reject has all three empty. Added a guard sentence for later slices (`data.md:101-102`, ADR 0015 "Revisit when", line 45).
- F4 accepted: `GET /api/app/persons` (`open_tickets`) is its own contract-change row (`api.md:123`).
- F5 accepted: a reassign with `target_at` on a `waiting_requester` ticket gets 409 `INVALID_STATUS_TRANSITION` (`flow.md:59`, AC71).
- F6 accepted: C7 records D3 as decided (`README.md:351`).
- The limitation note "ADR 0015 is not in commit `d154e02`" is not a defect: the ADR was added in `5bb8c15` and is unchanged since.

Result: REVISE at `d154e02`; round 2 checks the fixes.

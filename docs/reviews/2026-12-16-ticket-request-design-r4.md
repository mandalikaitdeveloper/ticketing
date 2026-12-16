# Review: ticket-request — DESIGN r4

Reviewed commit: `e29c823` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-request/review/design-r4.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan pesan netral ronde 4 sudah konsisten pada AC30, wireframe, dan elemen detail. Namun, masih ada konflik internal pada alur create: dua AC mensyaratkan replay, sementara flow membandingkan kategori aktif sebelum jalur insert dan tidak menjelaskan jalur replay ketika kategori sudah nonaktif.

Findings:
- id: F1
  severity: medium
  rule: S11, T08, BR4
  path: docs/modules/ticket/flow.md:87
  evidence: Langkah create membaca tiket dengan `(requester_id, K)`, tetapi langkah kategori aktif berada sebelum pemeriksaan ada/tidaknya tiket dan tidak menyebut bahwa replay melewati pemeriksaan kategori. Skenario: kategori tiket dinonaktifkan setelah create pertama, lalu klien mengulang request dengan key dan body yang sama. `api.md:27` menyebut endpoint kategori aktif saja, sedangkan kategori tersimpan pada tiket tetap ada. BR26 dan AC40 mensyaratkan replay mengembalikan tiket pertama; alur yang tertulis berisiko menolaknya karena kategori tidak lagi aktif.
  fix: Tegaskan bahwa tiket yang ditemukan dengan key dan hash sama langsung direplay tanpa validasi ulang kategori; validasi kategori hanya untuk create pertama. Tambahkan AC untuk replay setelah kategori dinonaktifkan.

Coverage: Membandingkan delta ronde 4 dan disposisi r1–r3; meninjau README (BR/AC/AB, klarifikasi, asumsi, Ready, hand-off, SOP), UI, API, data, flow, ADR 0013, indeks modul/arsitektur/PRD, dan konteks S1. Memeriksa keterlacakan aturan dan elemen UI, role gate, validasi, paginasi, transaksi dan row lock, versi dan prioritas 409, idempotency, kategori, nomor tiket, snapshot departemen, constraints, penghapusan, reset tes, dan konsistensi ADR.

Limitations: Tidak menjalankan tes atau mengubah file, sesuai instruksi. Pemeriksaan hanya membaca artefak desain dan konteks yang tersedia; tidak memverifikasi implementasi rencana, migrasi, atau perilaku runtime.
## Dispositions (author)

- F1 rejected with evidence: the create sequence at `e29c823` reads the ticket by `(requester_id, K)` first (`flow.md:87`) and reads the category only in the "not found" branch (`flow.md:92-93`), so a replay never meets the category check. The docs now say it in words (`234f162`): `flow.md:89` (replay answers the ticket as it is now), `flow.md:110` (step 6: a replay skips the category check), `flow.md:123` (the race loser skips it too), and AC63 (replay after the category became inactive → 200).

Result: REVISE at `e29c823`; round 5 (the cap) checks the clarification.

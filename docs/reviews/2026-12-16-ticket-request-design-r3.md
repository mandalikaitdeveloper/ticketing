# Review: ticket-request — DESIGN r3

Reviewed commit: `c8fb12a` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-request/review/design-r3.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Perbaikan F1 dan F2 ronde 2 sudah tercermin: replay pada kedua jalur mengembalikan tiket dengan nilai terkini, dan A7 menjelaskan kategori nonaktif saat edit. Penolakan F3 berlaku jika S2 tidak dirilis sendiri, tetapi desain masih menyebut alur konkret yang menyiratkan tindakan Admin IT sebelum Admin dapat membaca tiket.

Findings:
- id: F1
  severity: medium
  rule: BR16, DS-F03
  path: /Users/mandalika/Documents/Mandalika/ticketing-ticket-request/docs/modules/ticket/ui.md:126
  evidence: Wireframe detail selalu menampilkan “Menunggu Admin IT.” untuk tiket `new` (juga dirinci di baris 141), sementara BR13 menyatakan Admin IT baru membaca tiket mulai S5. Rencana rilis setelah S7 tidak memastikan pesan ini benar selama tiket menunggu antar-slice.
  fix: Nyatakan bahwa pesan berlaku setelah akses Admin IT tersedia, atau gunakan pesan netral untuk status `new` yang akurat sebelum S5.

Coverage: Memeriksa seluruh target desain, delta r3, disposisi r1–r2, keterlacakan BR/AC/UI/API, akses dan role gate, validasi, paginasi, transaksi dan lock, versi dan konflik, idempotency, sequence, snapshot departemen, invariants data, strategi hapus, reset test, ADR 0013, serta aturan desain dan pelajaran L048/L062/L137.
Limitations: Tidak menjalankan tes atau mengubah file sesuai instruksi. Tidak membuka ulang teks FRM-IT-03 di `/tmp`; rujukan dan interpretasi yang tercatat di dokumen desain menjadi dasar review.
## Dispositions (author)

Fixed in `86d8b7d`:

- F1 accepted: the `new` status text is now the neutral "Menunggu ditinjau tim IT." (`ui.md:126,141`, AC30 at `README.md:233`, deviation row at `README.md:116`). BR16 keeps its meaning: the IT team acts next.

Result: REVISE at `c8fb12a`; round 4 checks the fix.

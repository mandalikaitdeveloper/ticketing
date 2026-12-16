# Review: ticket-request — DESIGN r1

Reviewed commit: `1add295` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-request/review/design-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Desain memiliki konflik internal pada penanganan replay idempotency: perubahan tiket setelah pembuatan membuat replay untuk payload awal ditolak. Ada juga keputusan penamaan fitur yang belum konsisten antara desain dan acuan L048.

Findings:
- id: F1
  severity: high
  rule: S11, T08
  path: docs/modules/ticket/data.md:85
  evidence: Hash replay disimpan sebagai hash atas empat field create, tetapi empat field itu dapat berubah melalui edit. Skenario: buat tiket dengan key K dan payload P; edit tiket; kirim ulang K dan P setelah respons create hilang. Alur replay membandingkan hash P dengan hash payload tiket yang telah diedit, sehingga identik dengan permintaan awal berpotensi menghasilkan `IDEMPOTENCY_CONFLICT`, bukan hasil pertama.
  fix: Simpan hash payload awal secara immutable dan gunakan itu untuk replay; jangan mengubahnya saat edit. Tegaskan perilaku setelah tiket berubah pada alur idempotency dan ADR.
- id: F2
  severity: medium
  rule: L048
  path: docs/modules/ticket/README.md:17
  evidence: Modul ditetapkan sebagai `ticket`, dan ADR 0013 menyebut tabel `ticket_changes` di `docs/architecture/0013-ticket-change-contract.md:17`, tetapi L048 mensyaratkan record integrasi dinamai dengan business code dan kodenya dikunci selama klien menggunakannya. `number` adalah nomor urut tiket yang dapat berubah antar record, bukan kode fitur yang dikunci.
  fix: Tentukan dan dokumentasikan business code stabil untuk modul/fitur dan penggunaan path kontrak, atau catat alasan eksplisit mengapa aturan L048 tidak berlaku pada ticket.

Coverage: Membaca README requirements dan daftar BR/AC/AB, UI Elements dan permission matrix, API, data, flow, ADR 0013, aturan feature-design/module-documentation, backend rules, serta acuan S1 dan lesson L048/L062/L137. Meninjau konsistensi requirement-desain, endpoint-consumer, akses, status/version, transaksi, idempotency, FK, delete strategy, dan sequence.
Limitations: Tidak menjalankan tes atau mengubah file sesuai instruksi. Tidak memeriksa langsung spesifikasi lengkap FRM-IT-03 dan semua file S1; audit ini menggunakan dokumen desain dan ringkasan/rujukan yang tersedia di workspace.
## Dispositions (author)

Both findings rejected with evidence. The docs now state each point in one explicit sentence (`dce6770`):

- F1 rejected: `data.md:85` stores `request_hash` of the create request once, and `flow.md` → Idempotency → Replay compares the incoming hash with that stored hash, not with the edited fields. Added: "An edit never changes `idempotency_key` or `request_hash`" in `data.md:85`, `flow.md:117-118`, and ADR 0013 line 44; AC60 (replay after an edit → 200, `replayed: true`, current values) on BR26.
- F2 rejected: `TKT-<number>` is the business code; the number comes from an identity sequence and never changes. Added: "The number is the business code of a ticket. It never changes and is never reused, also after a cancel (L048)" in `data.md:114` and ADR 0013 line 45.

Result: REVISE at `1add295`; round 2 checks the clarifications.

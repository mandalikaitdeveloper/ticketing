# Review: ticket-reply-attachment — DESIGN r10

Reviewed commit: `4b494e1` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r10.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan BR12 dan AC22/AC31 selaras dengan cleanup tertunda dan temuan ronde 9 ditutup. Masih ada ketidaksesuaian desain yang memengaruhi akses dan idempotensi.

Findings:
- id: F1
  severity: high
  rule: S05, S11
  path: docs/modules/ticket/reply/flow.md:90-98, 102-109
  evidence: Replay diperiksa sebelum cek kepemilikan tiket. Request dengan key dan hash yang sama langsung mendapat hasil pertama, sebelum alur memastikan tiket itu milik pemanggil. Pada endpoint reply, key unik per sender tetapi tidak mencakup ticket number; key yang sama dan payload sama pada tiket lain milik orang yang sama dapat mengembalikan reply dari tiket pertama. Ini melewati scope tiket dan mengembalikan data di luar tiket pada URL yang diminta.
  fix: Sertakan identitas resource dalam hash/replay match, dan pastikan replay hanya mengembalikan hasil dalam scope tiket yang diminta. Selaraskan aturan dan skenario AC untuk replay lintas tiket.

Coverage: Saya membaca disposisi r1–r9, delta `e1474a7..HEAD`, target README/UI/API/data/flow dan ADR 0014, serta membandingkan BR/AC, sumber data elemen UI, akses Requester, multipart, idempotensi, transaksi, storage, link, tombstone, cleanup, sweep, dan Delta dengan aturan desain dan konteks S2.  
Limitations: Tidak menjalankan tes atau memeriksa implementasi, sesuai batas DESIGN read-only dan larangan eksplisit.

## Dispositions (author)

Fixed in `71cff79`:

- F1 accepted: the reply hash includes the URL ticket number; the scope check (404) runs before the replay lookup; a replay matches only when the hash is the same and the stored reply's `ticket_number` equals the URL ticket; a key reused on another ticket gives 409 `IDEMPOTENCY_CONFLICT`. The unique index stays `(sender_id, idempotency_key)`, so one key never acts on two tickets (`data.md`). The S2 create keeps its rule (no ticket in the URL). AC66, AB27, ADR 0014.

Result: REVISE at `4b494e1`; round 11 checks the fix (cap lifted by the user).

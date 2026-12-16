# Review: ticket-reply-attachment — DESIGN r11

Reviewed commit: `4988e10` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r11.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan replay lintas tiket pada r10 sudah diterapkan: scope diperiksa sebelum replay, dan hash reply mencakup nomor tiket. Namun, ada konflik baru dalam desain urutan pemeriksaan: flow mengharuskan scope check sebelum replay, tetapi juga menyatakan replay harus lebih dulu daripada pemeriksaan versi dan status.

Findings:
- id: F1
  severity: medium
  rule: S11, D14
  path: docs/modules/ticket/reply/flow.md:55-63, 102-107
  evidence: Urutan pemeriksaan menempatkan scope di langkah 2 dan replay di langkah 3, lalu menyatakan transaksi mengulang scope, versi, dan validator. Namun langkah 6 menyebut transaksi mengulang replay, versi, dan validator, tanpa mengulang scope check. Pada request paralel, tiket atau status dapat berubah setelah scope read awal dan sebelum transaksi; desain belum menetapkan scope ulang di bawah lock sebelum replay dikembalikan.
  fix: Tetapkan urutan pemeriksaan di dalam transaksi secara eksplisit. Ulangi scope dan kepemilikan item di bawah lock sebelum replay lookup, lalu selaraskan diagram, langkah alur, dan tabel urutan pemeriksaan.

Coverage: Saya membaca disposisi r1–r10, delta `4b494e1..HEAD`, dan target README, UI, API, data, flow, serta ADR 0014. Saya memeriksa cakupan BR/AC, sumber elemen UI, akses Requester, multipart dan batas body, upload dan cleanup, link presigned, delete bertanda, idempotensi, perubahan kontrak S2 dan caller, invariants data, Delta, serta konsistensi ADR.  
Limitations: Saya tidak menjalankan tes atau memeriksa implementasi, sesuai batas review DESIGN read-only.

## Dispositions (author)

Fixed in `07d2f5f`:

- F1 accepted: the in-lock order is the same in the order-of-checks section, the Post steps, and both diagrams: after the ticket row is locked (scoped by the requester), re-check scope and item ownership, then the replay lookup within that ticket, then the version, then the validator, then the write. The reads before the lock are fast paths only.

Result: REVISE at `4988e10`; round 12 checks the fix (cap lifted by the user).

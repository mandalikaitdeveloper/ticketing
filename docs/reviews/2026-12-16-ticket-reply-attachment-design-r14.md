# Review: ticket-reply-attachment — DESIGN r14

Reviewed commit: `04c8995` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r14.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan round 13 sudah menyelaraskan batas waktu sweep dengan kegagalan enqueue berulang, termasuk di AC65 dan ADR 0014. Namun flow masih menjanjikan pemeriksaan setiap key dalam satu siklus tanpa mendefinisikan siklus untuk listing yang berubah saat sweep berjalan.

Findings:
- id: F1
  severity: medium
  rule: J03
  path: docs/modules/ticket/reply/flow.md:234
  evidence: Flow menyatakan setiap key yang ada sepanjang satu siklus akan diperiksa, tetapi listing memakai continuation token dan tidak menetapkan snapshot atau batas listing yang tetap. Key yang ditambahkan di belakang cursor dapat terlewat sampai siklus berikutnya; syarat “Given a stable listing” hanya ada di AC65 (docs/modules/ticket/reply/README.md:276), bukan sebagai syarat jaminan flow atau ADR.
  fix: Definisikan cakupan satu siklus, misalnya sebagai listing yang stabil, lalu batasi klaim pemeriksaan dan waktu sesuai cakupan itu. Selaraskan flow, AC65, dan ADR 0014.

Coverage: Menilai delta `67c2845..HEAD`, disposisi r1–r13, dan seluruh target README, UI, API, data, flow, serta ADR 0014. Memeriksa cakupan BR/AC, sumber elemen UI, kontrak dan caller S2 melalui Delta, akses Requester, multipart, validasi upload, transaksi dan lock, idempotensi, storage dan cleanup, link presigned, tombstone, serta aturan repo.
Limitations: Tidak menjalankan tes atau memeriksa implementasi karena review DESIGN read-only dan instruksi melarangnya.

## Dispositions (author)

- F1 rejected with evidence: `flow.md:234` already defines the cycle and the changing listing in the same row: "`ListObjectsV2` returns keys in UTF-8 binary order. A key written behind the cursor during a cycle is skipped in that cycle and checked in the next one. **Guarantee:** every key that exists for a whole cycle is checked in that cycle." A key added during a cycle does not exist for the whole cycle, so the claim is exact for a changing listing; the next cycle checks it, and the time bound already covers it ("an orphan is checked at most 2 days after its creation"). AC65 tests the stable case on purpose. No change.

Result: REVISE at `04c8995`; round 15 checks the disposition (cap lifted by the user).

# Review: ticket-reply-attachment — DESIGN r16

Reviewed commit: `1054056` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r16.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Perbaikan round 15 sudah tercatat: batas file tunggal diperiksa setelah parse dan indeks parsial membatasi jumlah lampiran create. Namun flow masih tidak konsisten tentang berapa banyak data yang dibaca parser sebelum file ditolak.

Findings:
- id: F1
  severity: medium
  rule: S06, S22
  path: docs/modules/ticket/reply/flow.md:102-105
  evidence: Langkah 1 menyatakan controller mem-parsing seluruh multipart, sedangkan langkah 4 menyatakan `bodyLimit` membatasi apa yang dibaca parser dan memori permintaan maksimal 16 MiB. `bodyLimit` membatasi total body, bukan konsumsi memori parser; dokumen tidak menjelaskan mekanisme yang membatasi buffering. Karena file 5–16 MiB ditolak hanya setelah parse, batas per-file tidak membatasi data yang sudah dibaca.
  fix: Jelaskan mekanisme buffering dan batas memori yang benar-benar dijamin oleh parser, atau hapus klaim batas memori 16 MiB dan tetapkan batas sumber daya yang dapat ditegakkan sebelum parse.

Coverage: Saya memeriksa disposisi r1–r15, delta `9413c09..HEAD`, seluruh dokumen target, cakupan BR/AC dan sumber elemen UI, upload multipart, batas file, idempotensi, model data, link presigned, penghapusan dan cleanup, ADR 0014, Delta, serta aturan desain dan dokumentasi.

Limitations: Saya tidak menjalankan tes atau memeriksa implementasi, sesuai batas review DESIGN read-only.

## Dispositions (author)

Fixed in `3a09be4`:

- F1 accepted (wording): `flow.md` Post step 4 now names the mechanism: Hono `parseBody` reads the whole request through `Request.formData()` and buffers it; `bodyLimit` stops the read at 16 MiB with 413; a request buffers at most 16 MiB of body plus parser overhead [Likely, measured by a plan test]; the per-file and count checks run on the buffered parts before any storage put. The hard memory claim is gone.

Result: REVISE at `1054056`; round 17 checks the fix (cap lifted by the user).

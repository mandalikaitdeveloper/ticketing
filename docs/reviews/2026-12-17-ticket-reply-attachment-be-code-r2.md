# CODE review r2: ticket-reply-attachment, BE track (S3), four slices

Reviewed commit: 8fd95d2 (diff `4171fa4..8fd95d2`, split into 4 slices of the same diff; the diff files are `/tmp/ticketing-waves/s3-be/slice-{A,B,C,D}.diff`)
Reviewer: codex CLI, model gpt-6-luna, effort medium, `-s read-only`, one new session for each slice
Author: claude:claude-sonnet-5-5 (BE executor)
Stage: CODE, track `be` (plan tasks T7 to T22)
Round: 2 of cap 5 (slice A had a retry: round 3 for slice A only, because its first reply was BLOCKED and incomplete)
Spec: `.agents/prompt-review.md` template, one slice header each, and a common body with the decisions of the ARC contract-drift instruction
Reply saved: verbatim below (Indonesian).

Verdicts: slice A BLOCKED then REVISE (one low finding, counts as approved), slice B APPROVED, slice C APPROVED, slice D APPROVED.


## Slice A reply (round 2)

Verdict: BLOCKED  
Summary: [Certain] Saya belum membaca seluruh berkas dan dokumen wajib untuk slice A. Karena cakupan review belum lengkap, saya tidak dapat menyatakan semua temuan sudah dilaporkan atau memberi persetujuan.

Findings:
- id: F1
  severity: medium
  rule: -
  path: apps/api/scripts/verify-presign.ts:20-22
  evidence: `assertTestBucket` hanya memeriksa akhiran nama bucket `-test`. Skenario: endpoint produksi dipasangkan dengan bucket bernama `data-test` → guard lolos, lalu skrip dapat menulis dan menghapus objek pada endpoint itu.
  fix: Batasi juga endpoint yang diterima ke endpoint bucket uji yang eksplisit, atau gunakan allowlist endpoint uji.

Coverage: AGENTS.md, CLAUDE.md, docs/product-context.md; berkas penuh `s3.ts`, `document-file.ts`, `idempotency.ts`, `sweep-cursor.ts`, `env.ts`, `queue.ts`, `.env.example`, `verify-presign.ts`, `s3.test.ts`, `document-file.test.ts`, `idempotency.test.ts`, `sweep-cursor.test.ts`, `verify-presign.guard.test.ts`, `env.defaults.test.ts`, dan `fake-storage.ts`; sebagian `packages/shared/src/ticket/ticket.schema.ts`. Meninjau SigV4, sanitasi nama, deteksi berkas, hash/replay, konfigurasi, guard skrip, serta sebagian mutu tes dan skenario integrity.

Limitations: `s3.env.test.ts` gagal dibuka karena proses baca ditolak. Belum membaca `reply.schema.ts`, `enums.ts`, model dan migrasi Prisma, dokumentasi modul dan ADR yang diminta, plan, bukti security, maupun aturan dan checklist skill. Karena itu pemeriksaan kontrak, seluruh persyaratan, serta klasifikasi D03, D09, D12-D14 dan coverage OWASP belum lengkap.

## Slice B reply (round 2)

Verdict: APPROVED

Summary: **[Certain]** Tidak ada temuan high atau medium pada slice B. Implementasi sesuai alur cleanup yang ditinjau, dan pengujian mencakup retry, sweep, cursor, lock, resume, serta lima percobaan enqueue.

Findings:
- None.

Coverage:

### Coverage (owasp.md)

- Idempotency: not found — retry menghapus objek dan baris; sweep memakai `skipDuplicates`; tes mencakup pengulangan kedua run.
- Race conditions: not found — dua query batch dan insert unik menjaga deduplikasi; lock Redis mencegah sweep paralel; tes mencakup lock yang sedang dipegang. Tidak ada tes race untuk sweep dan penambahan attachment secara paralel.
- N+1: not found — sweep membuat dua query per halaman, bukan per objek; retry memakai batch terbatas.
- A01 Access control / API1 / API5 / API7: n/a — slice ini menambah worker dan queue, tanpa route atau URL dari pengguna.
- A02 Misconfiguration / API8: not found — queue dan worker memakai `BULL_PREFIX`, `bullConnection`, dan prefix Redis yang sesuai.
- A03 Supply chain: n/a — tidak ada perubahan dependensi.
- A04 Cryptography: n/a — tidak ada autentikasi, rahasia, atau operasi kriptografi baru.
- A05 Injection: not found — tidak ada SQL mentah atau input pengguna yang dirangkai menjadi query.
- A06 Insecure design / API6: not found — payload kosong divalidasi ketat; pekerjaan dan jumlah paralel dibatasi.
- A07 Authentication / API2: n/a — tidak ada alur autentikasi.
- A08 Data integrity: not found — row cleanup unik pada `object_key`; tes memeriksa objek muda, attachment yang tercatat, dan row cleanup yang sudah ada.
- A09 Logging and alerting: not found — kegagalan enqueue dan objek yang mencapai 10 percobaan dicatat dengan key; tidak ada klaim tentang alerting.
- A10 Exceptional conditions: not found — lock dilepas melalui `finally`; tes memeriksa kegagalan storage dan lima kegagalan enqueue.
- API3 Object properties: n/a — tidak ada endpoint atau DTO.
- API4 Resource consumption: not found — retry dibatasi 100 row dan konkurensi 5; sweep dibatasi 10 halaman per job.
- API9 Inventory: n/a — tidak ada route atau inventaris endpoint.
- API10 Third-party APIs: not found — pemanggilan storage dibungkus helper; kegagalan list diuji dan hasilnya tidak membuat row cleanup.

Limitations: Saya tidak menjalankan tes atau gate sesuai instruksi. Pemeriksaan storage memakai fake; bucket nyata dan bukti T20 tidak diperiksa. Saya tidak mengubah berkas OWASP karena instruksi review melarang perubahan berkas.

## Slice C reply (round 2)

Verdict: APPROVED  
Summary: [Likely] Tidak ada temuan high atau medium pada layanan yang ditinjau. Urutan pemeriksaan, scope, replay, penguncian, dan pembersihan objek sesuai alur yang ditetapkan.

Findings:
- Tidak ada.

Coverage: [Certain] Memeriksa `attachment.shared.ts`, `reply.service.ts`, `ticket.service.ts`, `ticket.utils.ts`, signer `s3.ts`, skema shared yang relevan, serta bagian alur untuk Post, Delete, Link, urutan pemeriksaan, replay, dan akses. Meninjau tes layanan untuk create dengan file, post, read, delete, link, utilitas, fixture, serta detail tiket; mencakup idempotency, race dan held-lock, N+1, D03, kepemilikan, `removable`, history, dan 404. OWASP: A01, A04–A06, A08–A10 dan API1, API3–API5 diperiksa; tenant isolation n/a (S09); supply chain n/a (tidak ada perubahan dependensi); autentikasi login n/a untuk layanan ini; API2 n/a (tidak meninjau autentikasi rute); API6 n/a (tidak ada alur bisnis sensitif di slice); API7 n/a (tidak ada konfigurasi inventaris API yang ditinjau); API8 n/a (tidak ada konfigurasi deployment yang ditinjau); API9 n/a (tidak ada inventaris versi API); API10 n/a (tidak ada konsumsi API eksternal berbasis URL pengguna).

Limitations: Tidak menjalankan tes atau gate sesuai instruksi. Tidak memeriksa bucket nyata; bukti signer dibatasi pada implementasi lokal dan dokumentasi yang tersedia.

## Slice D reply (round 2)

Verdict: APPROVED  
Summary: [Certain] Saya tidak menemukan temuan high atau medium pada HTTP layer yang diperiksa. Gate Requester, batas body, aturan multipart, respons link, dan pencatatan aktivitas sesuai kontrak serta memiliki tes perilaku.

Findings:
- Tidak ada.

Coverage: [Certain] route ticket dan reply, controller, parser multipart, shared schemas, `api.md`, model dan migrasi terkait, fixture route, tes create/reply/delete/link, serta signer SigV4 di `apps/api/src/lib/s3.ts`. OWASP: Idempotency—diperiksa melalui replay dan konflik; race conditions—pola route diuji status/version, implementasi service tidak termasuk slice; N+1—pola pagination diperiksa, tidak ada query per item pada HTTP layer; A01/API1/API5—gate eksplisit per registrasi dan tes 401/403 serta 404 scope; A02/API8—batas body diperiksa; A03—n/a, tidak ada perubahan dependensi; A04—signer diperiksa; A05—input dibatasi schema ketat, aktivitas tidak memuat teks/nama/link; A06/API6—abuse cases AB4, AB9, AB10, AB16 diperiksa; A07/API2—401 diuji; A08—aktivitas create/delete/link diperiksa; A09—baris audit diuji, alerting n/a; A10—kode error route diperiksa; API3—shape DTO diperiksa; API4—batas unggahan, jumlah file, dan query pagination diperiksa; API9—urutan route statis diperiksa; API10—n/a, tidak ada konsumsi API pihak ketiga pada layer ini. Tenant isolation n/a sesuai S09.

Limitations: [Certain] Tidak menjalankan tes atau gate sesuai instruksi. Pemeriksaan race condition, transaksi, penyimpanan di luar transaksi, dan query N+1 pada service tidak mencakup implementasi service; area tersebut berada di luar slice HTTP. Tes terhadap bucket nyata tetap terblokir karena tidak ada bucket, sesuai N6.

## Slice A reply (round 3, retry with the note on F1 and a copy of the env test)

Verdict: REVISE  
Summary: [Certain] SigV4 signing, storage environment validation, file-kind detection, and replay helpers match the reviewed contract. One filename boundary case can remove the detected type’s extension from the stored name and the download filename.

Findings:
- id: F1
  severity: low
  rule: BR17
  path: apps/api/src/lib/document-file.ts:48
  evidence: `baseFileName` truncates to 255 code points before `cleanFileName` returns the name unchanged for any non-empty result. For a PNG named with 255 characters followed by `.png`, the stored name loses `.png`; for a name ending at the limit with no extension, it also remains extensionless. The presign helper adds the key’s extension later, so the stored and downloaded names can differ.
  fix: Reserve space for the detected kind’s extension when cleaning the name, and add that extension when missing.

Coverage: [Certain] Read AGENTS.md, CLAUDE.md, product context; slice A implementation and test files, including the provided `s3.env.test.ts` copy; shared ticket/reply schemas and enums; relevant module flow; ADR 0014; and security evidence. Checked the S3 signer’s canonical request, encoding, signed headers, signing key, expiry, and available vector comparisons; Content-Disposition handling; file detection and name cleanup; idempotency hashing and replay decisions; storage environment rules; proof-script guard; and OWASP coverage areas for idempotency, races, N+1, authorization, configuration, cryptography, injection, design, authentication, integrity, logging, exceptions, object properties, resource consumption, inventory, and third-party APIs. Idempotency, transaction/storage ordering, and bounded sweep helpers were reviewed within this slice; N+1 service behavior is outside it.

Limitations: [Certain] Did not run tests or gates, contact a real bucket, or inspect other slices. Per instruction, made no repository changes and ran no Git commands.

## Dispositions

Slice A, round 2, F1 (medium: `assertTestBucket` checks the suffix `-test` only; a production endpoint with a bucket named `data-test` passes): **rejected**.
Evidence: plan T20 and note N6 fix the rule as "the script refuses a bucket whose name does not end in `-test`". The operator sets every `S3_*` variable by hand.
No test and no CI job runs the script against a server (`verify-presign.guard.test.ts` only proves that the guard ends the script before any request).
An endpoint allowlist needs ops knowledge that does not exist (N6: no bucket yet). If ops wants it, `ARC` adds it when the test bucket exists.
The round-2 reply of slice A was BLOCKED and incomplete (the reviewer could not open `s3.env.test.ts` and read none of the docs), so it was repeated once (round 3) with a copy of that test.

Slice A, round 3, F1 (low, BR17, `apps/api/src/lib/document-file.ts:48`: a name of 255 characters or more is cut at 255 code points and can lose its extension): **accepted as a low risk, no code change**.
Evidence: data.md → Data rules says the cleaning "cuts the result to 255 characters" and AC32 tests that cut. The kind of the file comes from the bytes, never from the extension (BR13).
`presignGetUrl` adds the extension of the stored key to the download name when it is missing (`lib/s3.ts` `contentDisposition`, test "an empty name becomes a name with the extension of the key"), so the user still downloads a file with the right extension.
A low finding does not start a new round (`review-loop.md` step 6): a round with only low findings open counts as `APPROVED`.

Slices B, C, D: no finding.

## Result

**APPROVED.** Every slice has no open high or medium finding. The loop ends here (`review-loop.md` step 3). No later round on this SHA.

Accepted risks (from the security evidence, not from this review): F3 (the own SigV4 signer is not proven against a real bucket, T20 blocked; the decision belongs to `ARC`), F4 (the retry run does a write for each row of a bounded batch), F5 (a 16 MiB body is buffered), F6 (a DELETE with no body gives 400), AB14, AB15, AB23, AB25.

The reviewers of slice B and C noted: no test races the sweep against a parallel attachment insert (slice B). The sweep only reads keys older than 1 day and skips every key with an attachment row, so a new attachment cannot claim an old key (the key is random per upload); no change.

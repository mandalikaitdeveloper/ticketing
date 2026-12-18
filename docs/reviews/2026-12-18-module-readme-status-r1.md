# Doc review r1 — row status of 11 module READMEs

Reviewed commit: `12fd5fd` (branch `docs/module-readme-status`, base `6898cee`) · Reviewer: Codex CLI `gpt-6-luna`, effort medium, read-only, three parallel parts · 2026-12-18

Scope: 259 rows (178 `planned`, 81 `draft`) set to `implemented`. Each part checked every changed row of its files against the code, the tests, and the QA reports.

| Part | Files | Verdict | Finding |
|---|---|---|---|
| s1 | ticket, ticket/reply | REVISE | reply BR20 |
| s2 | it-calendar, ticket/work, category, holiday | APPROVED | — |
| s3 | ticket/assignment, ticket/summary, ticket/dashboard, ticket/automation, notification | APPROVED | — |

## Disposition

- **reply BR20 (private storage):** partly accepted. The Ticketing part is implemented and tested: the put asks for no public ACL, and the only read address is a signed link of 300 s at most (`apps/api/src/test/lib/s3.test.ts`, AC38; `docs/qa/2026-12-17-be-qa-gaps.md` BB14). The bucket policy that refuses an unsigned read is an ops check (`docs/qa/2026-12-17-ticket-fe-takeover.md:765`). The row keeps `implemented` with a qualifier that names the ops check, as AB14 and AB19 keep theirs. The code part is done, so `planned` would be wrong.

## Raw replies

### s1

Verdict: **REVISE**

| File:line | ID | What is missing | Evidence | Suggested status |
|---|---|---|---|---|
| [docs/modules/ticket/reply/README.md:233](<docs/modules/ticket/reply/README.md:233>) | BR20 | The code uses private S3-style storage, but the bucket’s public access policy is an operational setting outside the code. QA explicitly leaves that bucket policy as an open ops check. | [docs/qa/2026-12-18-be-qa-gaps-2.md:43](<docs/qa/2026-12-18-be-qa-gaps-2.md:43>) notes the open bucket-policy check; [apps/api/src/lib/s3.ts:142](<apps/api/src/lib/s3.ts:142>) implements presigned access. | `planned (bucket policy verification)` |

### Coverage

| File | Changed rows checked |
|---|---:|
| `docs/modules/ticket/README.md` | 50 |
| `docs/modules/ticket/reply/README.md` | 54 |

### Limitations

Saya tidak menjalankan tes. Saya mencocokkan baris yang berubah dengan kode, skema bersama, dan laporan QA yang tersedia.

### s2

Verdict: APPROVED — setiap baris yang berubah sudah diimplementasikan atau didukung bukti yang sesuai.

| File | Baris diperiksa |
|---|---:|
| `docs/modules/it-calendar/README.md` | 35 |
| `docs/modules/ticket/work/README.md` | 39 |
| `docs/modules/category/README.md` | 6 |
| `docs/modules/holiday/README.md` | 6 |
| **Total** | **86** |

**Limitations:** Tidak menjalankan tes, sesuai instruksi. QA takeover mencatat beberapa hasil `PARTIAL` pada tingkat AC, termasuk validasi tahun di layar Holiday; bukti yang ditinjau tidak menunjukkan bagian aturan pada baris yang diubah sebagai belum diimplementasikan.

### s3

Verdict: APPROVED — **[Likely]** semua 70 baris yang berubah pada lima file ini sudah diimplementasikan. Saya mencocokkan kolom `Enforced in` atau `Test`, kode modul, dan laporan QA yang tersedia. Dua baris mempertahankan qualifier implementasi.

| File | Baris diperiksa |
|---|---:|
| `docs/modules/ticket/assignment/README.md` | 27 |
| `docs/modules/ticket/summary/README.md` | 17 |
| `docs/modules/ticket/dashboard/README.md` | 10 |
| `docs/modules/ticket/automation/README.md` | 7 |
| `docs/modules/notification/README.md` | 9 |
| **Total** | **70** |

**Limitations:** Saya tidak menjalankan tes. Penilaian berdasarkan pemeriksaan kode dan laporan QA yang tercatat; QA menyebut validasi perilaku ERP dan S3 masih manual.

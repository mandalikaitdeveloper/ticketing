# Review: ticket-assignment — DESIGN r2

Reviewed commit: `8b45f58` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-assignment/review/design-r2.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Putaran ini memperbaiki F1, F2, F4, F5, dan F6 dari review sebelumnya. F3 belum tertutup: asumsi bahwa assignment mengisi tiga field sekaligus tidak membuktikan bahwa tiket assigned dari S2/S6 selalu memiliki `target_at`.

Findings:
- id: F1
  severity: high
  rule: D13
  path: docs/modules/ticket/assignment/data.md:101
  evidence: Baris ini menyatakan assignment mengisi `assignee_id`, `priority`, dan `target_at` bersama. Namun flow mengizinkan transisi S2 ke S6 setelah assignment, sementara aturan di data.md dan ADR 0015 hanya menyebut invariant untuk tindakan S5. Jika tiket assigned dapat berada tanpa `target_at`, perubahan `priority` tanpa perubahan target melanggar CHECK yang mewajibkan ketiga nilai terisi bersama. Catatan “later slice” tidak menjamin tiket yang sudah ada memenuhi invariant.
  fix: Buktikan dan dokumentasikan bahwa setiap jalur yang membuat tiket assigned mengisi ketiga nilai, atau ubah invariant agar sesuai dengan jalur yang dapat menghasilkan tiket assigned tanpa target.

Coverage: [Certain] Saya memeriksa diff sejak d154e02, disposisi review r1, seluruh target README, UI, API, data, flow, ADR 0015, serta aturan feature-design, module-documentation, dan writing standard. Saya meninjau kontrak S2 dan alur S1/S6 terkait perubahan validator dan data.  
Limitations: Saya tidak menjalankan tes atau mengubah file sesuai batas review.

## Dispositions (author)

- F1 rejected again, with the proof now in the docs (`a353c54`): `data.md` → "Writers of `assignee_id`, `priority`, `target_at`" lists every writer in S1, S2, and S5. Only S5 assign sets the assignee, and it sets all three in one UPDATE; no writer sets any of them to null after that; S2 create writes all three null. No release and no data exist before S7, so the migration adds the CHECK while every row has all three null. S6 is not designed yet and is bound by the guard sentence (ADR 0015 "Revisit when").

Result: REVISE at `8b45f58`; round 3 checks the proof.

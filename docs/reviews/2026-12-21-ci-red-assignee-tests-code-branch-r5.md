# CODE review r5 — ci-red-assignee-tests (after the conflict merge with dev)

- Reviewed commit: `526d57da489346156384e119505b33543ea6eda9` (merge of `origin/dev` after PR #200; conflict resolved by keeping this branch's cleanup)
- Reviewer: codex-cli 0.179.0, `gpt-6-luna`, effort `medium`, `codex exec -s read-only`, no `git` (L215); coordinated by the session of PR #202 at the user's request

## Reply

Verdict: REVISE
Summary: [Certain] Cleanup menghapus data yang dibuat file ini dengan urutan anak lebih dulu. [Certain] Pelajaran L217 dan L218 tidak sepenuhnya sesuai dengan kode yang tersisa di `dev`.

Findings:
- id: F1
  severity: medium
  rule: -
  path: docs/lessons/L217-test-file-cleans-own-rows.md:3
  evidence: Pelajaran menyebut `ticket-assignees.route.test.ts` membuat SSO sessions di `beforeAll`, tetapi file membuat sesi melalui `request()` saat tes berjalan.
  fix: Ubah sebab agar menyatakan sesi dibuat oleh pemanggilan `request()` dalam tes, lalu dibersihkan di `afterAll`.
- id: F2
  severity: low
  rule: -
  path: docs/lessons/L218-codex-home-orca-stale.md:3
  evidence: L218 membahas kegagalan peluncuran Codex reviewer dan tidak terkait perubahan kode pada `dev` yang diperiksa diff ini.
  fix: Hapus L218 dari perubahan PR ini atau pindahkan ke perubahan tooling yang sesuai.

Coverage: Membaca penuh `/tmp/qa-lows/pr201-code.diff`, `/tmp/qa-lows/pr201-lessons.diff`, dan `apps/api/src/test/ticket/ticket-assignees.route.test.ts`.
Limitations: Tidak memeriksa `work-lists` atau kode `dev` secara langsung; tidak menjalankan git atau tes.
## Dispositions

- F1 (medium): accepted. L217 → Cause now says the SSO sessions come from `request()` in each test.
- F2 (low): rejected. L218 records an incident of this branch's review (the Codex home of Orca); a lesson lands with the job where it happened (`lessons-learned` → When to write one).

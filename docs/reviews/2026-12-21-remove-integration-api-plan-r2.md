# PLAN review r2 — remove the integration API

Reviewed commit: 6dbc40c0 (delta from bfc80dc9) · Reviewer: codex:gpt-6-luna, effort medium

```text
Verdict: REVISE  
Summary: [Certain] Delta menangani F1 dengan mengaitkan AC7 ke tes callback SSO dan meminta kasus stale key ditulis ulang. Namun, contoh klaim dalam rencana masih menyebut hanya stale key dan `unknown:key`, tanpa registry key yang diperlukan untuk membuktikan filtering.

Findings:
- id: F1
  severity: medium
  rule: S01
  path: docs/plans/2026-12-21-remove-integration-api.md:37
  evidence: T7 meminta klaim membawa `ticketing:integration:read`, satu registry key, dan `unknown:key`, tetapi AC7 hanya menyebut stale key; tes yang dikutip pada baris 156–169 saat ini mengharapkan stale key tetap ada.
  fix: Nyatakan di AC7 bahwa tes memasukkan stale key, registry key, dan unknown key, lalu memverifikasi sesi, `/me`, dan access token hanya mempertahankan registry key.

Coverage: Membandingkan disposition F1 dengan perubahan delta, serta memeriksa rentang `sso.callback.test.ts` baris 140–175 yang diminta.  
Limitations: Tidak membaca ulang target lengkap, tidak memeriksa temuan di luar delta, dan tidak menjalankan tes atau gate sesuai instruksi.```

## Dispositions

- F1 accepted. AC7 now states the three claim keys and the three places that keep only the registry key, the same as T7.

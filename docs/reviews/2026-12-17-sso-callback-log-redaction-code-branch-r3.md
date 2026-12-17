# CODE review r3 (delta): sso-callback-log-redaction

Reviewed commit: `7ffa002` · Delta: `f19bfd4..7ffa002` · Reviewer: codex CLI 0.172.0, model gpt-6-luna, effort medium, `-s read-only` · Builder: claude:claude-sonnet-5-5 · Round 3 (delta) · Result: APPROVED

## Cause of the round

An independent QA-style self-check of PR #136 (codex, read-only; `/tmp/frm-wave1/log/qa-selfcheck-r1.md`) returned CHANGES_REQUESTED with F1 (medium) and F2 (low).

## Dispositions of the self-check

- **F1 (medium): ACCEPTED, fixed in `7ffa002`.** The redaction missed `;` as a pair separator (`?x=1;code=SECRET`) and bracket keys (`code[]=SECRET`, with case variants). Hono splits the query on `&` only, so the metadata held `x: "1;code=SECRET"`. Fix: `redactQueryText` splits on `&` and `;`; `isRedactedQueryKey` drops a trailing bracket group; `redactQuery` applies the rule to string values (and arrays of strings). Tests (RED first, 6 failed): `test/app/log-redaction.test.ts` (whole app: `;` pairs, `code[]`, `CODE[]`, `code%5B%5D`, `code[0]`, `session_state[][]`) and `test/middleware/request.logger.test.ts` (metadata).
- **F2 (low): REJECTED, no code change.** Reason (the orchestrator, checked): in the example `"a".repeat(300) + ".pdf" + "x".repeat(20)` the last extension is `pdfxxxxxxxxxxxxxxxxxxxx`, not `pdf`. The refusal is correct. AC67 and QA BB16 say only the last extension counts. Keeping a cut extension that is not the last extension of the name would store a file whose name does not end in a valid extension.

## Reply

```text
Verdict: APPROVED  
Summary: [Certain] Delta menutup F1 pada log Hono dan metadata query. Tes baru mencakup separator titik koma dan key berkurung; saya tidak menjalankan tes atau gate.

Findings:
- Tidak ada.

Coverage: AGENTS.md, delta, `request.logger.ts`, kedua berkas tes yang berubah, plan, dan review r2. Saya memeriksa bentuk key, separator, pelestarian nilai query lain, serta kompleksitas regex pada query panjang.

Limitations: Saya tidak menjalankan tes atau gate, sesuai instruksi.
```

## Disposition

No finding. Nothing to accept or reject.

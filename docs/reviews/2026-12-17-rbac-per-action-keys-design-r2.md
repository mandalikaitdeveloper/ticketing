# DESIGN review r2: rbac-per-action-keys

- Reviewed commit: `4a328fc` (delta `9f62a5a..4a328fc`)
- Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only
- Author: Claude Code (Claude Sonnet 5.5)
- Previous review: [r1](2026-12-17-rbac-per-action-keys-design-r1.md)
- Verdict: APPROVED

## Reviewer reply

Verdict: APPROVED
Summary: [Certain] F1 and F2 of the previous review are fixed. The rollback steps now restore the grants before the redeploy, and the Jabatan key change cites BR21.

Findings:
- None.

Coverage: The delta in `docs/integration/ticketing-rbac-erp-change.md`, `docs/modules/rbac/README.md`, and `docs/modules/rbac/flow.md`; the dispositions of F1 and F2 in r1; ERP BR21, BR26, BR28, and BR29; release steps 1 to 7 and the Rollback section.
Limitations: The reviewer did not re-read the whole target. It ran no test or gate, as instructed.

## Accepted risks

- Round 1 said that the reviewer did not verify every `path:line` claim of `data.md` and `flow.md`. The author checked those lines (see r1). The PLAN review may re-check them.

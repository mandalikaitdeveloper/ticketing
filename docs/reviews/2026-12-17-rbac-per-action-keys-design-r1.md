# DESIGN review r1: rbac-per-action-keys

- Reviewed commit: `9f62a5a`
- Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (`codex exec -s read-only`)
- Author: Claude Code (Claude Sonnet 5.5)
- Target: `docs/modules/rbac/`, ADR 0023, `docs/integration/ticketing-rbac-erp-change.md`
- Verdict: REVISE

## Reviewer reply

Verdict: REVISE
Summary: [Certain] The rollback section contradicts the release order: the release step removes the old keys from the Jabatan, but the rollback relies on a Jabatan still holding them. Also, one ERP BR reference is wrong.

Findings:

- id: F1
  severity: medium
  path: docs/integration/ticketing-rbac-erp-change.md:29
  evidence: Step 7 removes the old role keys from the Jabatan after the smoke check. The Rollback section (line 109) says that a re-upload of the old manifest revives the role keys that a Jabatan still holds. After step 7, no Jabatan holds them; by ERP BR26 an unheld key is removed. Re-uploading the old file alone does not restore the grants before the old release runs.
  fix: Add a rollback step that gives the role keys back to the matching Jabatan before the redeploy, or limit step 7 until rollback is no longer needed.
  **Disposition: accepted.** Step 7 now records which Jabatan holds which role key. The Rollback section has a new item 2 that gives each role key back from that list, before the redeploy. Item 4 adds the new login.

- id: F2
  severity: low
  path: docs/modules/rbac/README.md:202
  evidence: The docs tie the end of sessions after a Jabatan key change to ERP BR13. That rule is BR21 in `docs/modules/sso/README.md:292`. BR13 is about ERP sessions ending or revoking a refresh family.
  fix: Replace the BR13 reference with BR21.
  **Disposition: accepted.** Fixed in `README.md` (BR17), `flow.md` (sequence note), and the ERP change document (step 6 and rollback item 4). Checked: `docs/modules/sso/README.md:292` is BR21 and covers exactly "an admin changes the key list of a Jabatan".

Coverage: AGENTS.md, CLAUDE.md, docs/product-context.md; backend rules S01, S05, S09, A08, D11, H06; module-documentation rules; all target docs; the architecture, module, and PRD indexes; the route list and mounts; the permission middleware, validator, registry, ticket utilities, and the ERP manifest rules BR13 and BR21 to BR29; the FRM Rev.00 matrix in the named file.
Limitations: The reviewer did not check every `Codebase findings`, `data.md`, and `flow.md` claim against every service and frontend file. Those claims are not fully verified by this round.

## Author check of the unverified claims

The author checked each cited `path:line` of `data.md` and `flow.md` against `9f62a5a` after the round: `ticket.service.ts:617` and `:326`, `work.service.ts:124`, `reply.service.ts:58` and `:162`,
`it-calendar.service.ts:134` and `:200`, `notification.service.ts:82`, `ticket-waiting.service.ts:72`, `target-missed.service.ts:25`, `dashboard.service.ts:72`, `person.service.ts:33` and `:64`,
`lib/validator.ts:29`, `schema.prisma:44` and `:93`, `ticket-access.ts:9`. All match.

## Candidate lessons

- An ERP "retire" step and a rollback step must be read together: a release step that removes grants breaks a rollback that relies on them. No lesson yet: one finding, fixed in the same commit, no incident.

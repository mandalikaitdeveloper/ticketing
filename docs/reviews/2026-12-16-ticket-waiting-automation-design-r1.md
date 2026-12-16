# Review DESIGN r1 — ticket-waiting-automation

Reviewed commit: 9d9aa3b6dd0bf59b01a0c821a6c42de4a6985288
Reviewer: Codex CLI, model gpt-6-luna, effort medium (roster 2026-12-16). Read-only (`codex exec -s read-only`).
Runs: two earlier runs failed with the Codex usage limit of the session account (no verdict; not counted). The third run used the account the user switched to (Orca codex account 70a33276).

## Reviewer reply

Verdict: REVISE  
Summary: [Certain] S10 design and its six files are available and reviewed. One medium finding remains: the test clock can be enabled in production mode if `DEPLOYMENT_STAGE=test`.

Findings:
- id: F1
  severity: medium
  rule: S24 / OWASP A02
  path: docs/modules/ticket/automation/README.md:172
  evidence: BR22 says production mode requires `DEPLOYMENT_STAGE`, but rejects the test clock only when the stage equals `production`. It does not forbid `NODE_ENV=production` with `DEPLOYMENT_STAGE=test` and `TEST_CLOCK_AT` set; AC31 likewise permits a test stage with a test time without limiting `NODE_ENV`.
  fix: Reject `TEST_CLOCK_AT` whenever `NODE_ENV=production`, or enforce that production mode requires `DEPLOYMENT_STAGE=production` and test that mismatch at API and worker startup.

Coverage:

| Area | Review result |
|---|---|
| Files and sources | Read all six S10 design files, AGENTS.md, CLAUDE.md, product context, S6 work docs and ADR 0016, the cited schema, S9 flow, S5 assignment API, design rules, and backend/frontend rule catalogs. |
| Goals, rules, acceptance criteria, terminology | Checked consistency across the six files, date arithmetic examples, coverage of screens and consumers, status transitions, and SOP decisions. |
| Idempotency | Not found: the design specifies version guards for T15 and a unique recipient/dedupe key for notices; AC10 and AB1 cover repeated and parallel job runs. |
| Race conditions | Not found: guarded drop update covers requester answer races; the update guard and lock cover concurrent job runs; T15 row locking and version checks cover close versus drop. These are design checks, not executed tests. |
| N+1 | Not found: drop writes are set-based and the design says it uses three statements; no per-row query is specified. Hand review only. |
| A01 Access control / API1 / API5 / API7 | Not found: documented route gates and IT Staff assignee scope return 404 out of scope; no user-supplied URL or SSRF path is introduced. |
| A02 Misconfiguration / API8 | Found: F1. |
| A03 Supply chain | n/a: no dependency change is specified. |
| A04 Cryptography | n/a: no cryptographic change is specified. |
| A05 Injection | Not found: the design specifies tagged/set-based SQL patterns and no user-controlled SQL identifiers. |
| A06 Insecure design / API6 | Not found: abuse cases and server-side status, actor, and time rules are specified; no script-abusable user flow is added. |
| A07 Authentication / API2 | Not found: S10 reuses the S6 authenticated close gate; no authentication mechanism changes. |
| A08 Data integrity | Not found: ticket changes and notifications are transactional in the described write paths; the design explicitly acknowledges no outbox. |
| A09 Logging and alerting | Not found: activity log behavior and worker logging are specified; alerting has no rule in the catalog. |
| A10 Exceptional conditions | Not found: stable 409/422 cases and rollback behavior are described; no fire-and-forget required work is proposed. |
| API3 Object properties | Not found: strict `{reason, version}` request and server-owned fields are specified. |
| API4 Resource consumption | Not found: job batches cap at 500; body limit and list sizes follow existing gates. |
| API9 Inventory | Not found: no public or integration route is introduced; the job has no HTTP surface. |
| API10 Third-party APIs | n/a: no third-party API call is introduced. |

Limitations: Saya tidak menjalankan tes atau gate, sesuai instruksi. Saya tidak memverifikasi isi FRM-IT-03 dari file sumber karena lokasi `/tmp/ticket-request/frm-it-03.txt` tidak tersedia dalam konteks pembacaan ini; evaluasi aturan bisnis memakai kutipan dan referensi yang ada di dokumen desain.
## Dispositions

- F1 (medium, test clock with `NODE_ENV=production` and stage `test`): **rejected**, documented as a residual risk. Reason: user decision D1 (README → Clarifications) makes `DEPLOYMENT_STAGE` the only signal because the test server may run with `NODE_ENV=production` (`apps/api/src/config/env.ts:24` has no other deployment value). Both proposed fixes refuse a test time in the production mode, which also refuses it on such a test server and breaks Q1 and D1. The scenario needs two wrong values on the production server. Fixed in 191ad94 as text only: BR22 states that the stage is the only signal and that the start writes a warning line; AB6 names the residual risk; ADR 0021 → Consequences records it.

## Candidate lessons

- An inherited `CODEX_HOME` keeps the old Orca Codex account after the user switches accounts in Orca. A reviewer run must read the current account directory (incident of this round; lesson at close-out if it repeats).

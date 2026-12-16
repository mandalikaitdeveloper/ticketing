# Review: rename-drp-to-ticketing — CODE be r1 (track be and contract, 3 slices)

Reviewed commit: `c02f76d` (range `e0478a1..c02f76d`) · Reviewer: AGY CLI 1.5.28, model `gemini-4-neon-high`, effort `high`, `agy --mode plan --sandbox` (user choice at the start bundle)
Author: Claude Code (`claude-opus-5-5`) · Prompts: `/tmp/rename-drp-to-ticketing/code-be/slice{1,2,3}.spec.txt` (heredoc template `/tmp/rename-drp-to-ticketing/code-be/template.txt`) · Mechanical rename diff `/tmp/rename-drp-to-ticketing/code-be/mechanical.diff`, deleted files `/tmp/rename-drp-to-ticketing/code-be/deleted.txt`

## Slice 1 reply (verbatim)

Verdict: REVISE
Summary: Core renames and route removals across slice 1 match ADR 0011 and keep the existing route auth and queue prefix invariants intact. Three medium gaps remain before approval: `.env.example` still ships `REDIS_DB=0` instead of forcing an own index, the T5 test suite checks `bullConnection` but never tests that `redisClient` uses `env.REDIS_DB`, and the T6 security evidence and plan ledger still lack the post-commit `check:security` PASS output and `self-review BE` row.

Findings:
- id: F1
  severity: medium
  rule: S04
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/.env.example:32
  evidence: Plan T5 (`docs/plans/2026-12-16-rename-drp-to-ticketing.md:94`) requires `own REDIS_DB values` in `.env.example`, and ADR 0011 item 9 (`docs/architecture/0011-ticketing-foundation.md:50-55`) removes the `REDIS_DB` default so a missing value stops startup instead of sharing DRP's index `0`. However, `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/.env.example:32` still keeps `REDIS_DB=0` (unchanged from DRP), and `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/lib/env.defaults.test.ts:73` locks it in with `expect(example).toMatch(/^REDIS_DB=\d+$/m)`. Scenario: running `cp apps/api/.env.example apps/api/.env` on a host with DRP starts Ticketing on `127.0.0.1:6379` DB `0`, bypassing the `REDIS_DB: num()` startup guard and sharing unprefixed `session:active:*` and `integration:auth-registry:*` keys with DRP.
  fix: Set `REDIS_DB=` (empty placeholder, matching `PASETO_LOCAL_KEY=` on line 36 so `envalid` stops startup until the operator chooses an unused index) in `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/.env.example:32`, and update `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/lib/env.defaults.test.ts:73` to assert `expect(example).toMatch(/^REDIS_DB=$/m)`.

- id: F2
  severity: medium
  rule: T01
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/lib/env.defaults.test.ts:57-63
  evidence: Plan T5 Verification (`docs/plans/2026-12-16-rename-drp-to-ticketing.md:94`) requires a test that both `redisClient` and `bullConnection` use `env.REDIS_DB`. ADR 0011 item 9 relies on `redisClient` (`apps/api/src/config/redis.ts:10`) for isolating unprefixed session and integration-registry keys. In `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/lib/env.defaults.test.ts:57-63`, `"the BullMQ connection uses env.REDIS_DB"` imports only `config/queue.ts` and asserts `bullConnection.db === 7`; no test verifies `redisClient.options.db`.
  fix: Add an assertion (or sibling test) in `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/lib/env.defaults.test.ts` that imports `apps/api/src/config/redis.ts` in a clean child process with `REDIS_DB: "7"`, prints `redisClient.options.db`, exits cleanly (`redisClient.disconnect(); process.exit(0)`), and asserts `code === 0` and `db === 7`.

- id: F3
  severity: medium
  rule: -
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md:29-34
  evidence: `backend-security-review` (`SKILL.md:254-258`) requires committing source and evidence, running `check:security` against `merge-base..HEAD`, recording the exact PASS output in `Re-review:`, committing the update, and re-verifying the same PASS output. Plan T6 (`docs/plans/2026-12-16-rename-drp-to-ticketing.md:96`) also requires a `self-review BE` ledger row. At commit `c02f76d`, `be-security.md:29-32` still records the pre-commit failure (`at 8c33b6d printed security-quality: FAIL (0 finding(s), 1 evidence error(s))`) and points to a `security be` ledger row that is absent from `/Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:190-212` (which stops at `hand-off contract | T12 | a902850`).
  fix: Run `bun run check:security -- --base e0478a16318214e74caf3589ab1c8c7d7d339bdb --head HEAD`, replace the `FAIL` line in `Re-review:` of `/Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md` with the post-commit `PASS` output, commit and re-run to confirm the same `PASS` output, and append the `self-review BE` (T6) ledger row in `/Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md`.

- id: F4
  severity: low
  rule: S04
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/test-environment.ts:30-34
  evidence: Line 31 checks `target.redisDb === undefined || !Number.isInteger(redisDb) || redisDb < 0`. When `target.redisDb` is `""` or `"   "` (e.g., `REDIS_DB=` in `.env.test`), `target.redisDb === undefined` is `false` and `Number("")` evaluates to `0`, which passes the guard whenever `developmentRedisDb` is not `0` (for example `1` on a host shared with DRP). `envalid` in `config/env.ts` still rejects `""` later when `setup.ts` loads, so `flushdb()` does not run on DB 0, but `assertTestEnvironment` itself fails to reject blank `REDIS_DB` and `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/test-environment.test.ts:24-26` tests only `undefined`.
  fix: Replace `target.redisDb === undefined` with `!target.redisDb?.trim()` at `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/test-environment.ts:31`, and add `redisDb: ""` and `redisDb: "   "` assertions in `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/test-environment.test.ts:24-26`.

- id: F5
  severity: low
  rule: S04
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/config/env.ts:38
  evidence: `REDIS_DB: num()` relies on `envalid`'s `num` validator (`/Users/mandalika/Documents/Mandalika/ticketing/apps/api/node_modules/envalid/dist/validators.js:51-56`), which uses `parseFloat(input)`. Inputs such as `REDIS_DB=-1`, `REDIS_DB=1.5`, or `REDIS_DB="0 # comment"` pass startup validation (`"0 # comment"` silently parses to `0`), unlike `positiveInt` on lines 4-8 and the integer `>= 0` check in `test-environment.ts:31`.
  fix: Define a `nonNegativeInt` validator in `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/config/env.ts` (using `Number(input)` and `Number.isInteger(value) && value >= 0`) and validate `REDIS_DB: nonNegativeInt()`.

Coverage: Checked `/tmp/rename-drp-to-ticketing/code-be/slice1.diff`, `/tmp/rename-drp-to-ticketing/code-be/deleted.txt`, `AGENTS.md`, Plan tasks T2/T4/T5/T6/T12, AC1-AC11, notes N1-N8, ADR 0011, `backend-dev-flow/references/rules.md`, `backend-code-review/SKILL.md`, `backend-security-review/SKILL.md`, `docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md`, `docs/reviews/2026-12-16-rename-drp-to-ticketing-fe-security.md`, and all 10 files of slice 1 (`apps/api/src/config/env.ts`, `apps/api/src/config/queue.ts`, `apps/api/src/modules/auth/sso/sso.controller.ts`, `apps/api/src/modules/application/app.routes.ts`, `apps/api/src/test/test-environment.ts`, `apps/api/scripts/prisma-test-target.sh`, `apps/api/.env.example`, `.github/workflows/sop-gate.yml`, `apps/api/package.json`, `package.json`). Cross-checked callers and tests: `apps/api/src/config/redis.ts`, `apps/api/src/app.ts`, `apps/api/src/rpc.ts`, `apps/api/src/server.ts`, `apps/api/src/worker.ts`, `apps/api/src/lib/session-cache.ts`, `apps/api/src/modules/application/{me,activity-log,integration-client}/*.route.ts`, `apps/api/src/modules/auth/{auth.route,auth.controller,auth.shared}.ts`, `apps/api/src/modules/auth/sso/{sso.route,sso.service,sso.shared}.ts`, `apps/api/src/modules/integration/integration.routes.ts`, `apps/api/src/queues/activity-log.{queue,processor}.ts`, `apps/api/src/modules/auth/cleanup/cleanup.{queue,worker}.ts`, `apps/api/src/test/{preload,setup}.ts`, `apps/api/src/test/lib/{env.defaults,logger,paseto}.test.ts`, `apps/api/src/test/test-environment.test.ts`, `apps/api/src/test/app/removed-routes.test.ts`, `apps/api/src/test/queues/job-schedule.test.ts`, `apps/api/src/test/activity-log/legacy-permission.test.ts`, `apps/api/src/test/auth/sso/{helpers,fake-provider,sso.callback.test,legacy-audience.test}.ts`, `apps/api/src/test/integration/integration-auth.test.ts`, `apps/api/src/test/migration/drp-baseline.test.ts`, `scripts/{check-bun-version,check-parity,check-security-quality}.ts`, `scripts/__tests__/{ticketing-scope,default-ports}.test.ts`, and `turbo.json`. Integrity classes: (1) Idempotency — n/a: slice 1 adds or modifies no mutating business endpoint or job processor; `app.routes.ts` removes four read-only catalog mounts and `sso.controller.ts` renames only the cookie constant. (2) Race conditions — checked: two concurrent `GET /api/auth/sso/callback` requests with `TICKETING-SSO-LOGIN` still hit the unchanged atomic `redisClient.getdel` in `apps/api/src/modules/auth/sso/sso.service.ts:61`, so at most one succeeds; no new shared mutable state or state transition was introduced (`prisma-test-target.sh:17-19` keeps the pre-existing `CREATE DATABASE` check-then-create, harmless under serial test runs). (3) N+1 — n/a: no database query or row loop was added or modified in slice 1.
Limitations: Read-only review; no tests, typechecks, convention scripts, or `check:security` commands were executed (author-reported verification results were taken as stated). Files outside slice 1 (slices 2 and 3, including `packages/shared/src/rbac/*`, `docs/integration/ticketing-permissions.json`, and `mechanical.diff` bulk renames) were not reviewed in full; `apps/api/scripts/prisma-test-target.sh` has no automated refusal test for `drp_test` (verified only by static inspection).

## Slice 2 reply (verbatim)

Verdict: REVISE
Summary: [Certain] Slice 2 has three medium findings around Redis database isolation testing and guarding: `env.defaults.test.ts` omits the plan-required test that `redisClient` uses `env.REDIS_DB`, `test-environment.test.ts` tests missing `REDIS_DB` with `developmentRedisDb: "0"` so it passes even if the old index-0 fallback returns, and `assertTestEnvironment` accepts blank `redisDb: ""` as index `0` via `Number("")`. Three low findings cover unchecked `stderr` in `env.defaults.test.ts`, trailing-slash slicing in `ticketing-scope.test.ts`, and an unrenamed `"drp:integration:read"` literal hidden by the whole-file allowlist on `paseto.test.ts`.

Findings:
- id: F1
  severity: medium
  rule: T01
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/lib/env.defaults.test.ts:57-63
  evidence: Plan T5 Verification (`docs/plans/2026-12-16-rename-drp-to-ticketing.md:94`) requires "`redisClient` and `bullConnection` use `env.REDIS_DB`", and ADR 0011 item 9 relies on `redisClient` (`apps/api/src/config/redis.ts:6-14`) using `env.REDIS_DB` to isolate unprefixed keys (`session:active:<id>`, `integration:auth-registry:<gen>`). Lines 57-63 only import `config/queue.ts` and assert `{ db: bullConnection.db, prefix: BULL_PREFIX }`; `redisClient` is never checked anywhere in this slice.
  fix: Add an assertion in `apps/api/src/test/lib/env.defaults.test.ts` that imports `apps/api/src/config/redis.ts` in a child process with `REDIS_DB: "7"`, attaches a no-op error listener, logs `redisClient.options.db`, disconnects `redisClient`, calls `process.exit(0)`, and asserts `db === 7`.

- id: F2
  severity: medium
  rule: T05
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/test-environment.test.ts:24-26
  evidence: The test `"rejects a missing test REDIS_DB instead of using index 0"` calls `assertTestEnvironment({ ...isolated, redisDb: undefined })`. Because `isolated` (`:4-7`) sets `developmentRedisDb: "0"`, the pre-T5 fallback `Number(target.redisDb ?? "0")` also evaluates to `0 === Number(developmentRedisDb)` and throws `"Destructive tests require an isolated Redis database"` (matching `.toThrow("Redis")`). Thus the test passes even if the index-0 fallback is restored, never tests CI (`developmentRedisDb: undefined`) or a non-zero dev index, and does not test blank `redisDb: ""`.
  fix: Assert `assertTestEnvironment` throws `"Redis"` for `redisDb: undefined`, `redisDb: ""`, and `redisDb: "   "` both with `developmentRedisDb` omitted (`{ nodeEnv: "test", databaseUrl: isolated.databaseUrl, redisDb: ... }`) and with a non-zero dev index (`{ ...isolated, developmentRedisDb: "2", redisDb: ... }`).

- id: F3
  severity: medium
  rule: S04
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/test-environment.ts:30-34
  evidence: Found while verifying `test-environment.test.ts` (file is outside slice 2's list, part of T5). `const redisDb = Number(target.redisDb);` followed by `target.redisDb === undefined || !Number.isInteger(redisDb) || redisDb < 0` lets `redisDb: ""` or `"   "` coerce via `Number("") === 0` (`Number.isInteger(0) === true`, `0 < 0 === false`). When `REDIS_DB=` is blank in `.env.test` or CI and `developmentRedisDb` is `undefined` or non-zero, `assertTestEnvironment` passes and allows `flushdb()` on Redis index `0`, violating ADR 0011 item 9 and AC4.
  fix: Reject empty or whitespace strings before numeric conversion (e.g., `const rawRedisDb = target.redisDb?.trim(); const redisDb = rawRedisDb ? Number(rawRedisDb) : Number.NaN;` and check `!rawRedisDb || !Number.isInteger(redisDb) || redisDb < 0 || ...`), covered by the new cases in F2.

- id: F4
  severity: low
  rule: T01
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/lib/env.defaults.test.ts:13-20
  evidence: `runChild` pipes `stderr` (`stderr: "pipe"`) but never reads or returns it. The test at lines 48-55 (`"the start fails without REDIS_DB instead of falling back to index 0"`) only checks `expect(code).not.toBe(0)` and `expect(out).not.toBe("started")`, so any unrelated import or validation error satisfies the assertion without proving `REDIS_DB` caused the failure (unlike `apps/api/src/test/auth/sso/sso.callback.test.ts:337,345`, which asserts `stderr` names the variable).
  fix: Read and return `stderr` in `runChild` (in parallel with `stdout`) and assert `expect(err).toContain("REDIS_DB")` at line 54.

- id: F5
  severity: low
  rule: -
  path: /Users/mandalika/Documents/Mandalika/ticketing/scripts/__tests__/ticketing-scope.test.ts:38
  evidence: `const relative = file.slice(ROOT.length + 1);` assumes `ROOT` has no trailing path separator. When `TICKETING_SCOPE_ROOT` is passed with a trailing slash (e.g., `/tmp/scratch/`), `join(ROOT, root)` normalizes the double slash while `ROOT.length + 1` slices one character too far (`"pps/api/src/test/lib/paseto.test.ts"`), breaking `DRP_KEY_FIXTURES.has(file)`.
  fix: Import `relative` from `"node:path"` and replace `file.slice(ROOT.length + 1)` with `relative(ROOT, file).replaceAll("\\", "/")`.

- id: F6
  severity: low
  rule: -
  path: /Users/mandalika/Documents/Mandalika/ticketing/scripts/__tests__/ticketing-scope.test.ts:14-17
  evidence: Plan N1 (`docs/plans/2026-12-16-rename-drp-to-ticketing.md:114-116`) exempts only the historical decrypted claim in `apps/api/src/test/lib/paseto.test.ts:24`. Because `DRP_KEY_FIXTURES` exempts the entire file `apps/api/src/test/lib/paseto.test.ts`, the active current-code test at `apps/api/src/test/lib/paseto.test.ts:44` (`describe("tokens issued by the current code")`) still passes `perms: ["drp:integration:read"]` unrenamed and passes the scope test undetected.
  fix: Rename `"drp:integration:read"` to `"ticketing:integration:read"` in `apps/api/src/test/lib/paseto.test.ts:44` while keeping the historical fixture claim at line 24 unchanged.

Coverage:
- Checked plan (`docs/plans/2026-12-16-rename-drp-to-ticketing.md`: tasks T2, T4, T5, T12; AC1-AC11; notes N1-N8), ADR 0011 (`docs/architecture/0011-ticketing-foundation.md`), `AGENTS.md`, backend rule catalog (`rules.md`), `backend-code-review`, `backend-security-review`, security evidence (`docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md`), `slice2.diff`, `deleted.txt`, and `mechanical.diff`.
- Read all 10 slice-2 files in full at commit `c02f76d`: `apps/api/src/test/lib/env.defaults.test.ts`, `apps/api/src/test/auth/sso/legacy-audience.test.ts`, `apps/api/src/test/test-environment.test.ts`, `apps/api/src/test/app/removed-routes.test.ts`, `apps/api/src/test/activity-log/legacy-permission.test.ts`, `apps/api/src/test/queues/job-schedule.test.ts`, `apps/api/src/test/auth/sso/helpers.ts`, `apps/api/src/test/activity-log/permissions.test.ts`, `scripts/__tests__/ticketing-scope.test.ts`, `scripts/__tests__/default-ports.test.ts`.
- Cross-checked implementation and support files referenced by slice-2 assertions: `apps/api/src/config/{env,redis,queue}.ts`, `apps/api/src/test/{test-environment,preload,setup}.ts`, `apps/api/src/modules/auth/sso/{sso.controller,sso.service}.ts`, `apps/api/src/modules/application/app.routes.ts`, `apps/api/src/worker.ts`, `apps/api/.env.example`, `apps/api/src/test/helpers/session.ts`, `apps/api/src/test/auth/sso/{fake-provider,sso.callback.test}.ts`, `apps/api/src/test/activity-log/route.test.ts`, `apps/api/src/test/lib/paseto.test.ts`.
- Integrity classes for slice 2:
  - Idempotency: n/a — slice 2 touches only test and test-helper files; it introduces no mutating API endpoint or job processor (note: `job-schedule.test.ts:28-36` still verifies `bootstrapActivityLogCleanup` idempotency).
  - Race conditions: n/a — slice 2 introduces no concurrent state transitions, locks, or shared mutable production state.
  - N+1: n/a — slice 2 adds no production database queries; `job-schedule.test.ts:16-25` uses cursor-batched Redis `SCAN` (`COUNT 500`).

Limitations:
- Read-only review per instructions: did not run tests, typechecks, `check:conventions`, `check:arch`, `check:parity`, or `check:security`; relied on the author's reported verification runs and static inspection of the files at `c02f76d`.
- Slices 1 and 3 of the BE/contract track were not reviewed in full (only specific source files referenced by slice-2 tests were opened to verify test accuracy).

## Slice 3 reply (verbatim)

Verdict: APPROVED
Summary: Slice 3 (RBAC catalog cleanup, required `group` metadata, ERP permission manifest builder/CLI, and generated `docs/integration/ticketing-permissions.json`) matches Plan T2/T12, AC3, ADR 0011 item 2, and the backend/shared rules with no high or medium findings. Two low-severity edge cases were found in the CLI `--` argument handling and the manifest byte-size assertion.

Findings:
- id: F1
  severity: low
  rule: -
  path: /Users/mandalika/Documents/Mandalika/ticketing/packages/shared/scripts/write-sso-manifest.ts:9
  evidence: Line 4 documents `bun run --cwd packages/shared manifest -- <path>`, while line 9 reads `process.argv[2]` directly (`const target = process.argv[2] ? resolve(process.argv[2]) : ...`). If invoked directly with a literal `--` separator (`bun scripts/write-sso-manifest.ts -- /tmp/out.json`) or through a runner that forwards `--`, `process.argv[2]` is `"--"` and the script writes a file literally named `--` in the working directory instead of `<path>`.
  fix: Skip a leading `"--"` before resolving the target path: `const arg = process.argv[2] === "--" ? process.argv[3] : process.argv[2]; const target = arg ? resolve(arg) : join(import.meta.dir, "../../../docs/integration/ticketing-permissions.json");`.
- id: F2
  severity: low
  rule: -
  path: /Users/mandalika/Documents/Mandalika/ticketing/packages/shared/src/rbac/sso-manifest.test.ts:54
  evidence: `expect(renderSsoManifest(manifest).length).toBeLessThanOrEqual(512 * 1024)` checks UTF-16 code units rather than UTF-8 byte length; non-ASCII characters in future Indonesian descriptions or group names occupy more bytes in UTF-8 than code units, undercounting against ERP's 512 KiB file-size cap.
  fix: Check UTF-8 bytes with `expect(Buffer.byteLength(renderSsoManifest(manifest), "utf8")).toBeLessThanOrEqual(512 * 1024);`.

Coverage:
- Checked files (full read at commit `c02f76d` plus `/tmp/rename-drp-to-ticketing/code-be/slice3.diff` and `/tmp/rename-drp-to-ticketing/code-be/deleted.txt`):
  - `/Users/mandalika/Documents/Mandalika/ticketing/packages/shared/src/rbac/permissions.ts` and `permissions.test.ts`
  - `/Users/mandalika/Documents/Mandalika/ticketing/packages/shared/src/rbac/permission-levels.ts` and `permission-levels.test.ts`
  - `/Users/mandalika/Documents/Mandalika/ticketing/packages/shared/src/rbac/permission-dependencies.ts` and `permission-dependencies.test.ts`
  - `/Users/mandalika/Documents/Mandalika/ticketing/packages/shared/src/rbac/sso-manifest.ts` and `sso-manifest.test.ts`
  - `/Users/mandalika/Documents/Mandalika/ticketing/packages/shared/scripts/write-sso-manifest.ts`
  - `/Users/mandalika/Documents/Mandalika/ticketing/docs/integration/ticketing-permissions.json`
  - `/Users/mandalika/Documents/Mandalika/ticketing/packages/shared/package.json`
- Cross-checked supporting files: `AGENTS.md`, `docs/plans/2026-12-16-rename-drp-to-ticketing.md`, `docs/architecture/0011-ticketing-foundation.md`, `docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md`, `.agents/skills/backend-dev-flow/references/rules.md` (+ `typescript-code.md`, `owasp.md`), `.agents/skills/backend-code-review/SKILL.md`, `.agents/skills/backend-security-review/SKILL.md`, `packages/shared/src/{index,enums}.ts`, `packages/shared/tsconfig.json`, `apps/api/prisma/schema.prisma`, `apps/api/src/modules/application/{app,activity-log/activity-log,integration-client/integration-client,me/me}.route.ts`, `apps/api/src/lib/permissions.ts`, `apps/api/src/middleware/permission.ts`, `apps/api/src/test/activity-log/{permissions,legacy-permission}.test.ts`, `apps/web/src/components/layout/sidebar.config.ts`, `scripts/__tests__/ticketing-scope.test.ts`.
- Requirements verified: ADR 0011 item 2, Plan T2/T12 and AC3 (only the 4 kept `ticketing:*` keys remain; removed modules deleted in `packages/shared/src/`; required `group` `"Log Aktivitas"` / `"Integrasi"` on every leaf; `format: 1`, `app: "ticketing"`, no `sso:` key; `docs/integration/ticketing-permissions.json` matches `renderSsoManifest(buildSsoManifest())` byte-for-byte with trailing newline; route/sidebar permission consumers align; rules G01–G15, H01–H07, D06, S01, S08, T01–T06).
- Integrity classes:
  - Idempotency: n/a — slice 3 defines immutable RBAC catalog constants and a deterministic build-time manifest generator with no HTTP mutation or DB state change; repeated runs of `write-sso-manifest.ts` overwrite the target with byte-identical output.
  - Race conditions: n/a — no shared mutable state, database transaction, or concurrent write path exists in `packages/shared/src/rbac/` or `write-sso-manifest.ts`.
  - N+1: n/a — zero database queries or outbound network calls exist in slice 3.

Limitations:
- Read-only review: no tests, typecheck, `check:conventions`, `check:parity`, or `manifest` generation commands were executed; verification results are taken from the author's report and verified statically by code inspection.
- `ERP-FLAMBOYAN/docs/integration/sso.md` and ERP ADR 0006 are outside the active workspace, so the exact ERP manifest schema limits (200 keys, 100/50 char caps, 20 `depends_on`, 512 KiB size, control-character regex) could not be cross-checked against the ERP source document directly.
- `packages/shared/scripts/write-sso-manifest.ts` has no automated unit test (only manual regeneration verification in T12) and sits outside `packages/shared/tsconfig.json` (`"include": ["src/**/*.ts"]`), so its TypeScript validity and CLI behavior were verified by hand only.

## Dispositions (author)

| Finding | Severity | Disposition | Fix commit |
|---|---|---|---|
| S1-F1 `.env.example` keeps `REDIS_DB=0` | medium | Accepted: `REDIS_DB=` (empty), test asserts it | `090b8cc` |
| S1-F2 / S2-F1 no `redisClient` test | medium | Accepted: child-process test that `redisClient.options.db` equals `REDIS_DB` | `090b8cc` |
| S1-F3 evidence still records FAIL; no `self-review BE` row | medium | Accepted: evidence `Re-review:` has the PASS line at `106d61c`; ledger rows `security be`, `self-review BE` added in this commit | this commit |
| S1-F4 / S2-F3 blank `REDIS_DB` passes the guard as index 0 | low / medium | Accepted: guard trims and refuses blank | `090b8cc` |
| S1-F5 `num()` accepts `-1`, `1.5`, `0 # comment` | low | Accepted: `nonNegativeInt` validator; tests for each value | `090b8cc` |
| S2-F2 missing-`REDIS_DB` test passes with the old fallback | medium | Accepted: cases without a development index and with index 2; `undefined`, `""`, `"   "` | `090b8cc` |
| S2-F4 `stderr` not read | low | Accepted: `runChild` returns `err`; tests assert `REDIS_DB` in it | `090b8cc` |
| S2-F5 trailing separator in `TICKETING_SCOPE_ROOT` | low | Accepted: `path.relative` | `3731454` |
| S2-F6 current-code PASETO test keeps `drp:integration:read` | low | Accepted: renamed to `ticketing:integration:read`; the historical fixture claim at line 24 stays | `090b8cc` |
| S3-F1 `--` argument in the manifest script | low | Accepted: skipped | `3731454` |
| S3-F2 size check counts code units | low | Accepted: `Buffer.byteLength(..., "utf8")` | `3731454` |

Verification after the fixes: API `src/test/lib src/test/test-environment.test.ts src/test/auth src/test/queues src/test/activity-log` 266 pass; shared gate 76 pass; `test:scripts` 227 pass; scope test with a trailing `/` root 3 pass; Turbo typecheck 4/4; `check:security` PASS (145 changed files).

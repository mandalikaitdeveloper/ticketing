# CODE review: web security headers and public health

Reviewer: `codex:gpt-6-luna`, effort medium, read-only. Standard tier, cap 2 rounds. Branch base `ec7de0df`.

| Round | Reviewed commit | Verdict |
|---|---|---|
| void | `bf954e67` | REVISE, void: the author saved the diff against `origin/dev`, which other branches moved. The three findings were reversed changes of other branches. Not a review round |
| 1 | `bf954e67` (diff `ec7de0df..bf954e67`, 7 files) | REVISE: F1, F2, F3 (medium) |

## Dispositions (round 1)

- F1 (health test leaves rows): rejected. `GET /health` runs `SELECT 1` and `PING` and writes no row. `health.route.test.ts` creates no fixture, so there is nothing to clean. Failed assertions restore the spies in `afterEach` (`health.route.test.ts:24-27`).
- F2 (streaming and Set-Cookie not tested): accepted. Test added: "keeps a streamed body and every Set-Cookie header of the handler response" (`server-entry.test.ts`). It passes. The test with a plain body is renamed to say "body".
- F3 (client bundle, client branch): accepted as evidence, not as a new test. Build grep at `dfdf8001`: 0 of 106 client assets contain `x-csp-nonce`, `getRequestHeader`, or `AsyncLocalStorage`. Recorded in the FE security file. The client branch is `.client(() => undefined)`, and the page hydrated in the browser check.

Candidate lesson: save a review diff against the plan's recorded base commit, not `origin/dev`. Covered by the existing `Base commit` field of the plan; no new lesson.

## Round 2

Reviewed commit `128a2583` (delta `bf954e67..128a2583`: the stream and Set-Cookie test, the FE security file, this record).
Verdict: APPROVED, no findings. The reviewer confirmed that the wrapper keeps a streamed body and both `Set-Cookie` values, that the build grep supports the client bundle claim, and that `/health` writes no row or key.

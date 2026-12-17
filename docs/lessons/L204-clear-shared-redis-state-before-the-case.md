# L204 — A test that counts Redis state clears it before the case

Date: 2026-12-18 · Area: backend · Source: CI · Status: active
Keywords: rate limit, Redis, file order, flaky, preload, flushdb, bucket, isolation, CI

## Symptom

On PR #162, `backend-integration` failed twice. The failed test was AC56 in `rate.limit.production.test.ts`. The same test passed on main and when it ran alone. The PR changed no file under `apps/api`.

## Cause

The preload flushes Redis only at the start and at the end of the run. In the CI order of #162, `origin.production.test.ts` ran just before the limiter test. It left 12 requests in the global bucket of 127.0.0.1. So request 89 got 429. The limiter test cleared the bucket only in `afterEach`. Bun can change the file order when the file set changes.

## Rule

A test that counts shared Redis state clears that state in `beforeEach`. Examples are a limiter bucket, a lock, and a counter.

## Guard

None yet. To find an order bug, run `bun test --serial --randomize --seed=<n>` on the two files. Seeds 3 and 5 failed before the fix.

## Evidence

The fix is `clearGlobalLimiter` in `beforeEach` and `afterEach` of `apps/api/src/test/middleware/rate.limit.production.test.ts`. A `redis-cli MONITOR` trace showed two `flushdb` calls per run. It also showed 12 limiter `eval` calls from the origin test.

# L203 — A 403 test must prove the reason, not only the status

Date: 2026-12-17 · Area: backend · Source: verify · Status: active
Keywords: 403, person row, false pass, profile, fixture, guard, category

## Symptom

The test "S6: an IT Staff keeps the S5 gate on the categories read: 403" passed. The rbac AC18 and the code say 200. The FE QA report called the test stale.

## Cause

The staff and Eka tokens had no person row. The service answered 403 "Profil pengguna belum tersedia", so the status matched while the key guard was open. The same false pass hid Eka in the list of 403 on the Requester endpoints, against rbac AC9.

## Rule

In a 403 test, give the fixture a person row and assert the error code.

## Guard

None yet. The fixed tests give the staff and Eka tokens a person row. A mutation of the guard key shows the AC18 tests fail.

## Evidence

Commit ed17ee8, test `AC18: an IT Staff reads the categories: 200` in `apps/api/src/test/ticket/ticket.route.test.ts`.

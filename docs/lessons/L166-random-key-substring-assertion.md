# L166 — Never assert that a random key lacks a short substring

Date: 2026-12-17 · Area: backend · Source: execution · Status: active
Keywords: flake, toContain, uuid, key, random, test, attachment

## Symptom

`ticket.create.files.service.test.ts:211` (AB12) failed on CI and locally about one run in sixteen: `Expected to not contain: "a.png"`, received the object key `ticket-attachments/…19d7dc04258a.png`.

## Cause

The test checked that the original file name `a.png` was not stored with `not.toContain("a.png")`. The object key is a random UUID plus the extension, so a UUID that ends in `a` contains the substring `a.png`.

## Rule

Assert an absent name with a value that cannot occur in a random hex key.

## Guard

The bugfix of PR #118 asserts the absence with a name whose letters cannot occur in a hex UUID. Review: `docs/reviews/2026-12-17-ticket-attachment-name-test-flake-code-branch-r1.md`.

## Evidence

PR #118 (`bugfix/ticket-attachment-name-test-flake`); failing runs on PR #117 (run of head `caced08`) and in the orchestrator verify of S9 (2026-12-17 04:14).

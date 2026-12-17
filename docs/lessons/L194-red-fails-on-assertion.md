# L194 — Red fails on assertion

Date: 2026-12-17 · Area: process · Source: review · Status: active
Keywords: red, fails, on, assertion

## Symptom

A new test showed RED with a TypeError for a missing export. The run did not show that the behavior was wrong.

## Cause

A TypeError fails before the test reaches its assertion. The same run also fails when the behavior is right.

## Rule

A RED run must fail on an assertion, not on a TypeError or an import error.

## Guard

Paragraph before the mutation check in `docs/conventions/testing-policy.md`. Related: L009, L107.

## Evidence

RBAC and FE takeover runs, 2026-12-17.

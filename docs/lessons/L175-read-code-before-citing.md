# L175 — Read code before citing it

Date: 2026-12-17 · Area: process · Source: imported from DRP-MWSH L170 (2026-11-16) · Status: active
Keywords: question, default, neighbor, source, claim, attachWorkerLogging, discovery

## Symptom

In DRP, a discovery question option said the deleted count reaches winston "lewat winston (attachWorkerLogging), sama seperti SSO cleanup". The user chose that option. Before the plan, a read of `apps/api/src/worker.ts` showed that `attachWorkerLogging` logs only errors and failed jobs.

## Cause

The agent assumed the behavior from the helper's name and from the neighbor pattern. It did not open the code path before it wrote the option. So the option cited a source that does not do what it said.

## Rule

Before a question option cites a neighbor's behavior, read that code path and cite its path:line.

## Guard

`.agents/skills/feature-discovery/SKILL.md` → step 6 "Ask in rounds", item 2 carries the rule line.

## Evidence

DRP-MWSH lesson L170: the correction note under Q7 in its `docs/modules/auth/README.md` → Clarifications; plan note N4 in its `docs/plans/2026-11-16-refresh-token-retention.md`. The skill line came to Ticketing with the DRP foundation (2026-12-16) and cited the DRP id; this file gives it a Ticketing id.

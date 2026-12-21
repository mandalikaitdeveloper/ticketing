# DESIGN review r1 — codex reviewer approval policy

Branch: `docs/codex-reviewer-approval-policy` · Reviewed commit: a7244ece · Base: origin/dev (b1387132)
Reviewer: codex:gpt-6-luna, effort medium (`codex exec -s read-only -c approval_policy=never`), exit 0
Inputs: commit-pinned copies in `/tmp/codex-reviewer-r1/` (plan, diff, transports.md, prompt-review.md, L221, probe logs)

```text
Verdict: REVISE

Findings:

F1 (medium) `orchestrator/references/transports.md:185` — The status says the no-flag run rejects **every** approval request and a review can end BLOCKED. The probe shows the CLI warning that requests are immediately rejected; it does not show a review ending BLOCKED in this probe. Fix: state only that `codex exec` rejects approval requests it receives, and cite L221 separately for the prior BLOCKED review.

F2 (low) `docs/lessons/L221-codex-reviewer-approval-policy-never.md:11` — “else approval requests are auto-rejected” overstates the evidence: the log says requests are immediately rejected. Fix: use “else `codex exec` immediately rejects approval requests it receives.”

F3 (low) `docs/plans/2026-12-22-codex-reviewer-approval-policy.md:25` — The reproduction command documents the `resume` option form with `-c approval_policy=never`, but the probe log shows `--config 'approval_policy="never"'` for `codex exec resume`. Fix: keep the plan’s reproduction command scoped to the non-resume probe, or use the syntax evidenced by the resume log.

Coverage: plan; complete diff; transports.md lines 160–205 and 276–300; prompt-review.md lines 40–70; L221; spec.md; outA.md; outA.log (searched); outB.md; outB.log (searched).```

## Dispositions

- F1 accepted. The status cell now states only what the CLI warning says, and names the 2026-12-21 BLOCKED review as L221.
- F2 accepted. The L221 rule uses the words of the CLI warning ("immediately rejects").
- F3 rejected. The plan's reproduction command is the `exec` probe, not the resume form. `-c` is the short form of `--config`; `outB.log` shows `approval: never` for `-c approval_policy=never`.

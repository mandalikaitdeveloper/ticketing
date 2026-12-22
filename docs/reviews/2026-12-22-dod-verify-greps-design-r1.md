# DESIGN review r1 — dod-verify-greps

Reviewed: 7443bf56 · Reviewer: codex:gpt-6-luna medium, exit 0

```text
Verdict: REVISE

Findings: F1 (medium) `docs/plans/2026-12-22-dod-verify-greps.md:18` — Design matches the diff, but the new Definition of done line omits the script’s default-base behavior. The plan says the line should match step 6 and CI, while CI passes an explicit base and the local command discovers one. Fix: clarify that the command uses the script’s default PR base; retain the conditional `--include-ui` instruction.  
F2 (low) `AGENTS.md:347` — The command and `--include-ui` condition are correct. The comment says “canonical greps 6a–6i on added lines,” but omits that the added lines are relative to the merge base. Fix: say “added lines since the merge base.”  
F3 (low) `docs/lessons/L225-final-verify-runs-verify-greps.md:23` — The updated Guard is accurate, but “the `--include-ui` condition” does not state when to use the flag. Fix: name `src/components/ui/**` as the condition, consistent with step 6. The added sentences meet the 20-word procedural and 25-word descriptive limits.

Coverage: `/tmp/dod-r1/diff.diff`; `.agents/skills/frontend-verify/SKILL.md`; `.agents/skills/frontend-verify/scripts/verify-greps.ts` header and lines 1–45; `.github/workflows/sop-gate.yml` verify-greps step; `docs/testing/ci.md` frontend-gate row; `docs/conventions/writing-standard.md`.```

## Dispositions (r1)

- F1, F2: accepted; the comment names the merge base and that the script finds the PR base (c5cffc82).
- F3: accepted; the Guard names `src/components/ui/**` (c5cffc82).

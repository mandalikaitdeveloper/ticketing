# L212 — Check the commit file list

Date: 2026-12-18 · Area: process · Source: user · Status: active
Keywords: git commit, git rm, staged, show --stat, fold, review diff, working tree, missing file

## Symptom

PR #190 ("fold L211 into docs/team.md") merged with one change only: the deleted lesson file.
After the merge, `lessons.ts check` on `origin/dev` printed `L211: index row without an entry file`.
`docs/team.md` had no item 6.

## Cause

The agent ran `git rm` on the lesson, edited `docs/team.md` and the index, then ran `git commit` without `git add`.
Only the staged deletion went into the commit. `lessons.ts check` passed, because it reads the working tree.
The reviewer opened the working-tree files and approved them, so nobody compared the commit with the intent.
CI does not run `lessons.ts check`, so `ci-ok` stayed green.

## Rule

After each commit, compare git show --stat with the intended files; build the review diff from that commit.

## Guard

`lessons-learned` → Fold step 7 tells the author to stage with explicit paths and check `git show --stat HEAD`.
No script check yet. A CI step that runs `lessons.ts check` would catch a broken index; that is a follow-up.

## Evidence

Commit `03ee481` (stat: 1 file, the deletion only); merge `1462992`. The fix commit of this branch adds the
missing `docs/team.md` item 6 and the folded index row.

Second case (2026-12-18, `feature/ticket-target-start`): one shell call ran a failing fix script, the commit, and the review launch. The commit held only a review record, and PLAN review r3 reviewed an empty delta (`docs/reviews/2026-12-18-ticket-target-start-plan-r3.md`).

Third case (2026-12-18, `feature/ticket-multi-assignee`): the same chained call stopped after the first file of six; DESIGN review r3 checked one fix only (`docs/reviews/2026-12-18-ticket-multi-assignee-design-r3.md`). The orchestrator now edits, checks `git diff --stat`, commits, checks `git show --stat`, and only then launches the reviewer, each in its own call.

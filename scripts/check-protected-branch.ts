#!/usr/bin/env bun
// Checks branch names against the job-type prefixes. The repo installs no Git hooks
// (docs/ai-development-flow.md §8.2): branch-finish runs `--branch <name>` before a push.
// validatePush also reads `git push --porcelain`-style rows on stdin.

/**
 * Long-lived branches. Nobody pushes to them. `dev` changes only through a merged PR.
 * `staging` and `main` change only through the promote workflow (docs/ai-development-flow.md §2.0.1).
 */
export const PROTECTED_BRANCHES = ["dev", "staging", "main"] as const;

/** Branch prefixes per job type (docs/ai-development-flow.md §2.0). */
export const JOB_PREFIXES = ["feature", "bugfix", "hotfix", "refactor", "chore", "docs"] as const;
const BRANCH = new RegExp(`^refs/heads/(?:${JOB_PREFIXES.join("|")})/[a-z0-9]+(?:-[a-z0-9]+)*$`);
const ZERO_OID = /^0+$/;

export function validateBranch(name: string): string[] {
    if ((PROTECTED_BRANCHES as readonly string[]).includes(name)) {
        return [`Direct push to ${name} is prohibited; ${name === "dev" ? "use a PR" : "only the promote workflow writes it"}.`];
    }
    if (BRANCH.test(`refs/heads/${name}`)) return [];
    const prefixes = JOB_PREFIXES.map((p) => `${p}/`).join(", ");
    return [`${name}: use <prefix>/<kebab-name>, prefix one of ${prefixes}.`];
}

export function validatePush(input: string): string[] {
    const errors: string[] = [];
    const protectedRefs = new Set(PROTECTED_BRANCHES.map((b) => `refs/heads/${b}`));
    for (const [index, row] of input.split(/\r?\n/).entries()) {
        if (!row.trim()) continue;
        const fields = row.trim().split(/\s+/);
        const [localRef, localOid, remoteRef, remoteOid] = fields;
        if (fields.length !== 4 || !localRef || !remoteRef || !localOid || !remoteOid ||
            !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(localOid) ||
            !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(remoteOid) ||
            !remoteRef.startsWith("refs/")) {
            errors.push(`Malformed push update at line ${index + 1}`);
            continue;
        }
        if (protectedRefs.has(remoteRef)) {
            errors.push(`Direct push to ${remoteRef} is prohibited; ${remoteRef === "refs/heads/dev" ? "use a PR" : "only the promote workflow writes it"}.`);
            continue;
        }
        // A deletion (local oid all zeros) and a tag need no job-type prefix.
        if (ZERO_OID.test(localOid) || !remoteRef.startsWith("refs/heads/")) continue;
        if (!BRANCH.test(remoteRef)) {
            const prefixes = JOB_PREFIXES.map((p) => `${p}/`).join(", ");
            errors.push(`${remoteRef}: use <prefix>/<kebab-name>, prefix one of ${prefixes}.`);
        }
    }
    return errors;
}

if (import.meta.main) {
    try {
        const i = process.argv.indexOf("--branch");
        const name = i === -1 ? undefined : process.argv[i + 1];
        if (i !== -1 && !name) throw new Error("--branch needs a value");
        const errors = name ? validateBranch(name) : validatePush(await Bun.stdin.text());
        for (const error of errors) console.error(error);
        process.exitCode = errors.length ? 1 : 0;
    } catch {
        console.error("Cannot read the branch name or the push updates; refusing.");
        process.exitCode = 1;
    }
}

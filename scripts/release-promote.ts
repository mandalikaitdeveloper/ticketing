#!/usr/bin/env bun
// Writes the release branches (docs/ai-development-flow.md §2.0.1). Only the promote workflow runs it.
//   bun scripts/release-promote.ts staging --source <dev-sha> [--remote origin] [--dry-run]
//   bun scripts/release-promote.ts production [--staging-sha <sha>] [--remote origin] [--dry-run]
// Each run adds one commit on top of the branch head. It uses git plumbing and a push without force,
// so the history of `staging` and `main` stays linear. It never merges.
import { cleanTreeId, git, type GitResult } from "./release-tree.ts";

export const DEV = "dev";
export const STAGING = "staging";
export const MAIN = "main";

const SHA = /^[0-9a-f]{7,40}$/i;
const DEV_SOURCE = /^Source: dev@([0-9a-f]{40})$/m;

export type PromoteStatus = "pushed" | "dry-run" | "skipped";

export interface PromoteResult {
    status: PromoteStatus;
    /** The new commit; set when status is `pushed` or `dry-run`. */
    commit?: string;
    reason: string;
}

export interface PromoteOptions {
    cwd: string;
    remote?: string;
    dryRun?: boolean;
}

const IDENTITY = {
    GIT_AUTHOR_NAME: "github-actions[bot]",
    GIT_AUTHOR_EMAIL: "41898282+github-actions[bot]@users.noreply.github.com",
    GIT_COMMITTER_NAME: "github-actions[bot]",
    GIT_COMMITTER_EMAIL: "41898282+github-actions[bot]@users.noreply.github.com",
};

function must(result: GitResult, what: string): string {
    if (!result.ok) throw new Error(`${what} failed: ${result.err || result.out}`);
    return result.out;
}

function remoteRef(remote: string, branch: string): string {
    return `refs/remotes/${remote}/${branch}`;
}

/** The commit a remote-tracking ref points to, or undefined when the branch does not exist. */
function head(cwd: string, remote: string, branch: string): string | undefined {
    const result = git(["rev-parse", "--verify", "--quiet", `${remoteRef(remote, branch)}^{commit}`], cwd);
    return result.ok ? result.out : undefined;
}

function isAncestor(cwd: string, ancestor: string, descendant: string): boolean {
    return git(["merge-base", "--is-ancestor", ancestor, descendant], cwd).ok;
}

function resolveCommit(cwd: string, sha: string): string {
    if (!SHA.test(sha)) throw new Error(`"${sha}" is not a commit id`);
    return must(git(["rev-parse", "--verify", `${sha}^{commit}`], cwd), `resolve ${sha}`);
}

function fetchAll(cwd: string, remote: string): void {
    must(git(["fetch", "--quiet", "--no-tags", remote, `+refs/heads/*:refs/remotes/${remote}/*`], cwd), "git fetch");
}

/** Makes the commit with `tree`, parent `parent`, and `message`; pushes it to `branch` without force. */
function commitAndPush(
    opts: PromoteOptions, branch: string, tree: string, parent: string | undefined, message: string,
): PromoteResult {
    const { cwd, remote = "origin", dryRun = false } = opts;
    const args = ["commit-tree", tree, ...(parent ? ["-p", parent] : []), "-F", "-"];
    const commit = must(git(args, cwd, { input: message, env: IDENTITY }), "git commit-tree");
    if (dryRun) return { status: "dry-run", commit, reason: `would push ${commit} to ${branch}` };
    must(git(["push", "--quiet", remote, `${commit}:refs/heads/${branch}`], cwd), `git push ${branch}`);
    return { status: "pushed", commit, reason: `pushed ${commit} to ${branch}` };
}

/** Commits the clean tree of dev commit `source` on `staging`. */
export function promoteStaging(opts: PromoteOptions & { source: string }): PromoteResult {
    const { cwd, remote = "origin" } = opts;
    fetchAll(cwd, remote);
    const source = resolveCommit(cwd, opts.source);
    const dev = head(cwd, remote, DEV);
    if (!dev || !isAncestor(cwd, source, dev)) throw new Error(`${source} is not on ${DEV}`);

    const parent = head(cwd, remote, STAGING);
    if (parent) {
        // A late run must not move staging back to an older dev commit.
        const last = DEV_SOURCE.exec(must(git(["log", "-1", "--format=%B", parent], cwd), "git log"))?.[1];
        if (last && isAncestor(cwd, source, last)) {
            return { status: "skipped", reason: `${STAGING} already holds dev ${last.slice(0, 7)}, which includes ${source.slice(0, 7)}` };
        }
    }
    const tree = cleanTreeId(source, cwd);
    if (parent && must(git(["rev-parse", `${parent}^{tree}`], cwd), "git rev-parse") === tree) {
        return { status: "skipped", reason: `${STAGING} already has the clean tree of ${source.slice(0, 7)}` };
    }
    const message = `release(${STAGING}): dev ${source.slice(0, 7)}\n\nSource: dev@${source}\n`;
    return commitAndPush(opts, STAGING, tree, parent, message);
}

/** Copies the tree of a `staging` commit to `main`, unchanged. */
export function promoteProduction(opts: PromoteOptions & { stagingSha?: string }): PromoteResult {
    const { cwd, remote = "origin" } = opts;
    fetchAll(cwd, remote);
    const staging = head(cwd, remote, STAGING);
    if (!staging) throw new Error(`${STAGING} does not exist`);
    const source = opts.stagingSha ? resolveCommit(cwd, opts.stagingSha) : staging;
    if (!isAncestor(cwd, source, staging)) throw new Error(`${source} is not on ${STAGING}`);

    const devLine = DEV_SOURCE.exec(must(git(["log", "-1", "--format=%B", source], cwd), "git log"))?.[0];
    if (!devLine) throw new Error(`${source} has no "Source: dev@<sha>" line; it is not a promote commit`);
    const tree = must(git(["rev-parse", `${source}^{tree}`], cwd), "git rev-parse");
    const parent = head(cwd, remote, MAIN);
    if (parent && must(git(["rev-parse", `${parent}^{tree}`], cwd), "git rev-parse") === tree) {
        return { status: "skipped", reason: `${MAIN} already has the tree of ${STAGING} ${source.slice(0, 7)}` };
    }
    const message = `release(${MAIN}): ${STAGING} ${source.slice(0, 7)}\n\nSource: ${STAGING}@${source}\n${devLine}\n`;
    return commitAndPush(opts, MAIN, tree, parent, message);
}

function option(name: string): string | undefined {
    const i = process.argv.indexOf(name);
    if (i === -1) return undefined;
    const value = process.argv[i + 1];
    if (!value || value.startsWith("--")) throw new Error(`${name} needs a value`);
    return value;
}

if (import.meta.main) {
    try {
        const target = process.argv[2];
        const common = { cwd: process.cwd(), remote: option("--remote"), dryRun: process.argv.includes("--dry-run") };
        let result: PromoteResult;
        if (target === "staging") {
            const source = option("--source");
            if (!source) throw new Error("staging needs --source <dev-sha>");
            result = promoteStaging({ ...common, source });
        } else if (target === "production") {
            result = promoteProduction({ ...common, stagingSha: option("--staging-sha") });
        } else {
            throw new Error("usage: release-promote.ts staging --source <sha> | production [--staging-sha <sha>]");
        }
        console.log(`${result.status}: ${result.reason}`);
    } catch (error) {
        console.error(error instanceof Error ? error.message : "release-promote failed");
        process.exitCode = 1;
    }
}

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promoteProduction, promoteStaging } from "../release-promote.ts";
import { git } from "../release-tree.ts";

let base: string;
let origin: string;
let work: string;

function put(path: string, content: string): void {
    const file = join(work, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
}

/** Commits on dev in the working clone and pushes dev. Returns the commit id. */
function devCommit(message: string): string {
    git(["add", "-A"], work);
    git(["-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "-q", "-m", message], work);
    git(["push", "-q", "origin", "dev"], work);
    return git(["rev-parse", "HEAD"], work).out;
}

const remoteHead = (branch: string): string => git(["rev-parse", `refs/heads/${branch}`], origin).out;
const body = (sha: string): string => git(["log", "-1", "--format=%B", sha], origin).out;

beforeEach(() => {
    base = mkdtempSync(join(tmpdir(), "release-promote-test-"));
    origin = join(base, "origin.git");
    work = join(base, "work");
    mkdirSync(work);
    git(["init", "-q", "--bare", "-b", "dev", origin], base);
    git(["init", "-q", "-b", "dev"], work);
    git(["remote", "add", "origin", origin], work);
    put("package.json", "{}");
    put("apps/api/src/server.ts", "export {};\n");
    put("docs/a.md", "a\n");
    devCommit("feat: first");
});

afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("promoteStaging", () => {
    test("creates staging as a root commit with the clean tree and the Source line", () => {
        const dev = git(["rev-parse", "HEAD"], work).out;
        const result = promoteStaging({ cwd: work, source: dev });
        expect(result.status).toBe("pushed");
        const staging = remoteHead("staging");
        expect(staging).toBe(result.commit as string);
        expect(git(["rev-list", "--parents", "-n", "1", staging], origin).out).toBe(staging);
        expect(body(staging)).toBe(`release(staging): dev ${dev.slice(0, 7)}\n\nSource: dev@${dev}`);
        const files = git(["ls-tree", "-r", "--name-only", staging], origin).out.split("\n").sort();
        expect(files).toEqual(["apps/api/src/server.ts", "package.json"]);
    });

    test("adds a commit on top of the staging head (linear history)", () => {
        promoteStaging({ cwd: work, source: git(["rev-parse", "HEAD"], work).out });
        const first = remoteHead("staging");
        put("apps/api/src/server.ts", "export const a = 1;\n");
        const dev2 = devCommit("feat: second");
        const result = promoteStaging({ cwd: work, source: dev2 });
        expect(result.status).toBe("pushed");
        const second = remoteHead("staging");
        expect(git(["rev-list", "--parents", "-n", "1", second], origin).out).toBe(`${second} ${first}`);
        expect(git(["rev-list", "--count", "staging"], origin).out).toBe("2");
    });

    test("skips when the clean tree equals the staging tree", () => {
        promoteStaging({ cwd: work, source: git(["rev-parse", "HEAD"], work).out });
        const before = remoteHead("staging");
        put("docs/a.md", "changed\n");
        const dev2 = devCommit("docs: change");
        const result = promoteStaging({ cwd: work, source: dev2 });
        expect(result.status).toBe("skipped");
        expect(remoteHead("staging")).toBe(before);
    });

    test("skips a late run for an older dev commit", () => {
        const dev1 = git(["rev-parse", "HEAD"], work).out;
        put("apps/api/src/server.ts", "export const a = 1;\n");
        const dev2 = devCommit("feat: second");
        expect(promoteStaging({ cwd: work, source: dev2 }).status).toBe("pushed");
        const before = remoteHead("staging");
        const late = promoteStaging({ cwd: work, source: dev1 });
        expect(late.status).toBe("skipped");
        expect(remoteHead("staging")).toBe(before);
    });

    test("refuses a commit that is not on dev", () => {
        git(["checkout", "-q", "-b", "side"], work);
        put("apps/api/src/server.ts", "export const side = 1;\n");
        git(["add", "-A"], work);
        git(["-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "-q", "-m", "side"], work);
        const side = git(["rev-parse", "HEAD"], work).out;
        expect(() => promoteStaging({ cwd: work, source: side })).toThrow("not on dev");
    });

    test("dry run pushes nothing", () => {
        const result = promoteStaging({ cwd: work, source: git(["rev-parse", "HEAD"], work).out, dryRun: true });
        expect(result.status).toBe("dry-run");
        expect(git(["rev-parse", "--verify", "--quiet", "refs/heads/staging"], origin).ok).toBe(false);
    });

    test("rejects text that is not a commit id", () => {
        expect(() => promoteStaging({ cwd: work, source: "dev; rm -rf /" })).toThrow("not a commit id");
    });
});

describe("promoteProduction", () => {
    function stageTwice(): { s1: string; s2: string; dev1: string; dev2: string } {
        const dev1 = git(["rev-parse", "HEAD"], work).out;
        promoteStaging({ cwd: work, source: dev1 });
        const s1 = remoteHead("staging");
        put("apps/api/src/server.ts", "export const a = 1;\n");
        const dev2 = devCommit("feat: second");
        promoteStaging({ cwd: work, source: dev2 });
        return { s1, s2: remoteHead("staging"), dev1, dev2 };
    }

    test("copies the exact tree of the staging head and keeps both Source lines", () => {
        const { s2, dev2 } = stageTwice();
        const result = promoteProduction({ cwd: work });
        expect(result.status).toBe("pushed");
        const main = remoteHead("main");
        expect(git(["rev-parse", `${main}^{tree}`], origin).out).toBe(git(["rev-parse", `${s2}^{tree}`], origin).out);
        expect(git(["rev-list", "--parents", "-n", "1", main], origin).out).toBe(main);
        expect(body(main)).toBe(`release(main): staging ${s2.slice(0, 7)}\n\nSource: staging@${s2}\nSource: dev@${dev2}`);
    });

    test("adds a commit on top of main, and a rollback uses an older staging sha", () => {
        const { s1, s2 } = stageTwice();
        promoteProduction({ cwd: work, stagingSha: s1 });
        const first = remoteHead("main");
        expect(promoteProduction({ cwd: work }).status).toBe("pushed");
        const second = remoteHead("main");
        expect(git(["rev-list", "--parents", "-n", "1", second], origin).out).toBe(`${second} ${first}`);
        const back = promoteProduction({ cwd: work, stagingSha: s1 });
        expect(back.status).toBe("pushed");
        const third = remoteHead("main");
        expect(git(["rev-parse", `${third}^{tree}`], origin).out).toBe(git(["rev-parse", `${s1}^{tree}`], origin).out);
        expect(git(["rev-list", "--count", "main"], origin).out).toBe("3");
        expect(s2).not.toBe(s1);
    });

    test("skips when main already has the tree", () => {
        stageTwice();
        promoteProduction({ cwd: work });
        const before = remoteHead("main");
        expect(promoteProduction({ cwd: work }).status).toBe("skipped");
        expect(remoteHead("main")).toBe(before);
    });

    test("refuses a commit that is not on staging", () => {
        stageTwice();
        const devOnly = git(["rev-parse", "HEAD"], work).out;
        expect(() => promoteProduction({ cwd: work, stagingSha: devOnly })).toThrow("not on staging");
    });

    test("fails when staging does not exist", () => {
        expect(() => promoteProduction({ cwd: work })).toThrow("staging does not exist");
    });
});

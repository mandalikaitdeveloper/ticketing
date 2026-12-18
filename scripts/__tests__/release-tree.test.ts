import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { cleanTreeId, git, listTree, writeCleanTree } from "../release-tree.ts";

let repo: string;

function put(path: string, content: string, mode = 0o644): void {
    const file = join(repo, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content, { mode });
}

function commit(message: string): string {
    git(["add", "-A"], repo);
    git(["-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "-q", "-m", message], repo);
    return git(["rev-parse", "HEAD"], repo).out;
}

beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "release-tree-test-"));
    git(["init", "-q", "-b", "dev"], repo);
    put("package.json", "{}");
    put("deploy.sh", "#!/usr/bin/env bash\n", 0o755);
    put("apps/api/src/server.ts", "export {};\n");
    put("apps/api/src/test/server.test.ts", "// test\n");
    put("apps/web/src/app.tsx", "export {};\n");
    put("docs/readme.md", "# docs\n");
    put(".agents/skills/x/SKILL.md", "skill\n");
    commit("seed");
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

describe("cleanTreeId", () => {
    test("holds only runtime files", () => {
        const tree = cleanTreeId("HEAD", repo);
        const names = git(["ls-tree", "-r", "--name-only", tree], repo).out.split("\n").sort();
        expect(names).toEqual(["apps/api/src/server.ts", "apps/web/src/app.tsx", "deploy.sh", "package.json"]);
    });

    test("stays equal when only an excluded file changes", () => {
        const before = cleanTreeId("HEAD", repo);
        put("docs/readme.md", "# changed\n");
        put("apps/api/src/test/server.test.ts", "// changed\n");
        commit("docs and test only");
        expect(cleanTreeId("HEAD", repo)).toBe(before);
    });

    test("changes when a runtime file changes", () => {
        const before = cleanTreeId("HEAD", repo);
        put("apps/api/src/server.ts", "export const a = 1;\n");
        commit("runtime change");
        expect(cleanTreeId("HEAD", repo)).not.toBe(before);
    });

    test("keeps the executable bit", () => {
        const tree = cleanTreeId("HEAD", repo);
        expect(git(["ls-tree", tree, "deploy.sh"], repo).out.startsWith("100755")).toBe(true);
    });
});

describe("listTree", () => {
    test("lists every committed file with its mode", () => {
        const entries = listTree("HEAD", repo);
        expect(entries.map((e) => e.path)).toContain("docs/readme.md");
        expect(entries.find((e) => e.path === "deploy.sh")?.mode).toBe("100755");
    });
});

describe("writeCleanTree", () => {
    test("copies the committed runtime files and nothing else", async () => {
        const out = join(repo, "..", `${repo.split("/").pop()}-out`);
        try {
            const summary = await writeCleanTree("HEAD", out, repo);
            expect(summary.files).toBe(4);
            expect(readFileSync(join(out, "apps/api/src/server.ts"), "utf8")).toBe("export {};\n");
            expect(existsSync(join(out, "docs"))).toBe(false);
            expect(existsSync(join(out, ".agents"))).toBe(false);
            expect(existsSync(join(out, "apps/api/src/test"))).toBe(false);
            expect(statSync(join(out, "deploy.sh")).mode & 0o111).not.toBe(0);
        } finally {
            rmSync(out, { recursive: true, force: true });
        }
    });

    test("reads the committed blob, not the working tree", async () => {
        put("apps/api/src/server.ts", "export const dirty = true;\n");
        const out = join(repo, "..", `${repo.split("/").pop()}-out2`);
        try {
            await writeCleanTree("HEAD", out, repo);
            expect(readFileSync(join(out, "apps/api/src/server.ts"), "utf8")).toBe("export {};\n");
        } finally {
            rmSync(out, { recursive: true, force: true });
        }
    });

    test("lists the same files as the tree id", async () => {
        const out = join(repo, "..", `${repo.split("/").pop()}-out3`);
        try {
            await writeCleanTree("HEAD", out, repo);
            const fromTree = git(["ls-tree", "-r", "--name-only", cleanTreeId("HEAD", repo)], repo).out.split("\n").sort();
            const fromDir = Bun.spawnSync(["find", ".", "-type", "f"], { cwd: out }).stdout.toString()
                .split("\n").filter(Boolean).map((p) => p.slice(2)).sort();
            expect(fromDir).toEqual(fromTree);
        } finally {
            rmSync(out, { recursive: true, force: true });
        }
    });

    test("refuses a folder that is not empty", async () => {
        const out = join(repo, "occupied");
        mkdirSync(out);
        writeFileSync(join(out, "x"), "x");
        await expect(writeCleanTree("HEAD", out, repo)).rejects.toThrow("not empty");
    });
});

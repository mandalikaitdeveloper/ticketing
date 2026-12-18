#!/usr/bin/env bun
// Builds the clean tree: the runtime files of one commit (scripts/release-manifest.ts).
//   bun scripts/release-tree.ts --out <dir> [--ref <rev>]   copies the files into <dir> (default ref: HEAD)
//   bun scripts/release-tree.ts --tree [--ref <rev>]        prints the git tree id of the clean tree
// The files come from the committed blobs of <rev>, never from the working tree.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { filterRuntimeFiles } from "./release-manifest.ts";

export interface GitResult {
    ok: boolean;
    out: string;
    err: string;
}

/** Runs git in `cwd`. `input` goes to stdin; `env` adds to the process environment. */
export function git(args: string[], cwd: string, opts: { input?: string; env?: Record<string, string> } = {}): GitResult {
    const result = Bun.spawnSync(["git", "-C", cwd, ...args], {
        stdin: opts.input === undefined ? undefined : Buffer.from(opts.input),
        env: { ...process.env, ...opts.env },
    });
    return { ok: result.exitCode === 0, out: result.stdout.toString().trim(), err: result.stderr.toString().trim() };
}

function must(result: GitResult, what: string): string {
    if (!result.ok) throw new Error(`${what} failed: ${result.err || result.out}`);
    return result.out;
}

export interface TreeEntry {
    mode: string;
    type: string;
    oid: string;
    path: string;
}

/** Every file of the commit, with its mode and blob id. */
export function listTree(ref: string, cwd: string): TreeEntry[] {
    const raw = must(git(["ls-tree", "-r", "-z", "--full-tree", ref], cwd), `git ls-tree ${ref}`);
    const entries: TreeEntry[] = [];
    for (const row of raw.split("\0")) {
        if (!row) continue;
        const tab = row.indexOf("\t");
        const [mode = "", type = "", oid = ""] = row.slice(0, tab).split(" ");
        entries.push({ mode, type, oid, path: row.slice(tab + 1) });
    }
    return entries;
}

/** The git tree id of the clean tree of `ref`. No file is written to the working tree. */
export function cleanTreeId(ref: string, cwd: string): string {
    const dir = mkdtempSync(join(tmpdir(), "release-index-"));
    const env = { GIT_INDEX_FILE: join(dir, "index") };
    try {
        must(git(["read-tree", ref], cwd, { env }), `git read-tree ${ref}`);
        const all = must(git(["ls-files", "-z"], cwd, { env }), "git ls-files").split("\0").filter(Boolean);
        const keep = new Set(filterRuntimeFiles(all));
        const drop = all.filter((path) => !keep.has(path));
        if (drop.length > 0) {
            must(git(["update-index", "--force-remove", "-z", "--stdin"], cwd, { env, input: drop.join("\0") + "\0" }), "git update-index");
        }
        return must(git(["write-tree"], cwd, { env }), "git write-tree");
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

/** Reads blobs through one `git cat-file --batch` process. */
async function readBlobs(oids: string[], cwd: string): Promise<Map<string, Buffer>> {
    const blobs = new Map<string, Buffer>();
    if (oids.length === 0) return blobs;
    const proc = Bun.spawn(["git", "-C", cwd, "cat-file", "--batch"], {
        stdin: Buffer.from(oids.join("\n") + "\n"),
        stdout: "pipe",
        stderr: "pipe",
    });
    const data = Buffer.from(await new Response(proc.stdout).arrayBuffer());
    if ((await proc.exited) !== 0) throw new Error(`git cat-file failed: ${await new Response(proc.stderr).text()}`);
    let pos = 0;
    while (pos < data.length) {
        const eol = data.indexOf(0x0a, pos);
        const [oid = "", type = "", size = ""] = data.subarray(pos, eol).toString().split(" ");
        if (type !== "blob") throw new Error(`object ${oid} is not a blob (${type || "missing"})`);
        const start = eol + 1;
        const end = start + Number(size);
        blobs.set(oid, data.subarray(start, end));
        pos = end + 1;
    }
    return blobs;
}

export interface TreeSummary {
    files: number;
    bytes: number;
}

/** Copies the runtime files of `ref` into `out`. `out` must be missing or empty. */
export async function writeCleanTree(ref: string, out: string, cwd: string): Promise<TreeSummary> {
    const target = resolve(out);
    if (existsSync(target) && readdirSync(target).length > 0) throw new Error(`${target} is not empty`);
    const runtime = new Set(filterRuntimeFiles(listTree(ref, cwd).map((entry) => entry.path)));
    const entries = listTree(ref, cwd).filter((entry) => runtime.has(entry.path));
    for (const entry of entries) {
        if (entry.type !== "blob") throw new Error(`${entry.path}: submodules are not allowed in the clean tree`);
    }
    const blobs = await readBlobs([...new Set(entries.map((entry) => entry.oid))], cwd);
    mkdirSync(target, { recursive: true });
    let bytes = 0;
    for (const entry of entries) {
        const content = blobs.get(entry.oid);
        if (!content) throw new Error(`${entry.path}: blob ${entry.oid} not read`);
        const file = join(target, entry.path);
        mkdirSync(dirname(file), { recursive: true });
        if (entry.mode === "120000") {
            symlinkSync(content.toString(), file);
        } else {
            writeFileSync(file, content);
            chmodSync(file, entry.mode === "100755" ? 0o755 : 0o644);
        }
        bytes += content.length;
    }
    return { files: entries.length, bytes };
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
        const ref = option("--ref") ?? "HEAD";
        const out = option("--out");
        if (process.argv.includes("--tree")) {
            console.log(cleanTreeId(ref, process.cwd()));
        } else if (out) {
            const summary = await writeCleanTree(ref, out, process.cwd());
            console.log(`clean tree of ${ref}: ${summary.files} files, ${summary.bytes} bytes -> ${resolve(out)}`);
        } else {
            throw new Error("usage: release-tree.ts --out <dir> [--ref <rev>] | --tree [--ref <rev>]");
        }
    } catch (error) {
        console.error(error instanceof Error ? error.message : "release-tree failed");
        process.exitCode = 1;
    }
}

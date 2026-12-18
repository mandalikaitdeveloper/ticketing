import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { copyFileSync, chmodSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "../release-tree.ts";

const ROOT = join(import.meta.dir, "..", "..");
let repo: string;
let elsewhere: string;

function deploy(args: string[], env: Record<string, string> = {}) {
    const result = Bun.spawnSync(["bash", join(repo, "deploy.sh"), ...args], {
        cwd: elsewhere,
        env: { ...process.env, TICKETING_ENV: "", ...env },
    });
    return { code: result.exitCode, out: result.stdout.toString(), err: result.stderr.toString() };
}

beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "deploy-test-"));
    elsewhere = mkdtempSync(join(tmpdir(), "deploy-cwd-"));
    git(["init", "-q", "-b", "staging"], repo);
    copyFileSync(join(ROOT, "deploy.sh"), join(repo, "deploy.sh"));
    chmodSync(join(repo, "deploy.sh"), 0o755);
});

afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
    rmSync(elsewhere, { recursive: true, force: true });
});

describe("deploy.sh", () => {
    test("has valid bash syntax", () => {
        expect(Bun.spawnSync(["bash", "-n", join(ROOT, "deploy.sh")]).exitCode).toBe(0);
    });

    test("dry run on staging prints every step and runs none, from another folder", () => {
        const { code, out } = deploy(["--dry-run"]);
        expect(code).toBe(0);
        expect(out).toContain("branch=staging TICKETING_ENV=staging");
        for (const text of [
            "git fetch --prune origin staging",
            "git checkout --force -B staging origin/staging",
            "bun install --frozen-lockfile",
            "(cd apps/api && bunx prisma migrate deploy)",
            "(cd apps/api && bunx prisma generate)",
            "bun run build",
            "pm2 startOrReload ecosystem.config.cjs --update-env",
            "pm2 save",
        ]) expect(out).toContain(text);
    });

    test("main maps to the production environment", () => {
        const { code, out } = deploy(["--dry-run", "--branch", "main"]);
        expect(code).toBe(0);
        expect(out).toContain("branch=main TICKETING_ENV=production");
    });

    test("refuses another branch without --force", () => {
        const refused = deploy(["--dry-run", "--branch", "feature/x"]);
        expect(refused.code).toBe(1);
        expect(refused.err).toContain("use --force");
        expect(deploy(["--dry-run", "--branch", "feature/x", "--force"]).code).toBe(0);
    });

    test("rejects an unknown option and a missing --branch value", () => {
        expect(deploy(["--nope"]).code).toBe(1);
        expect(deploy(["--branch"]).code).toBe(1);
    });
});

describe("ecosystem.config.cjs", () => {
    test("names three apps with the environment suffix", () => {
        const run = (env: string) => Bun.spawnSync(["bun", "-e", `console.log(JSON.stringify(require(${JSON.stringify(join(ROOT, "ecosystem.config.cjs"))}).apps))`], {
            env: { ...process.env, TICKETING_ENV: env },
        });
        const ok = run("production");
        expect(ok.exitCode).toBe(0);
        const apps = JSON.parse(ok.stdout.toString()) as { name: string; script: string; args: string; interpreter: string }[];
        expect(apps.map((a) => a.name)).toEqual(["ticketing-api-production", "ticketing-worker-production", "ticketing-web-production"]);
        expect(apps.map((a) => a.args)).toEqual(["src/server.ts", "src/worker.ts", ".output/server/index.mjs"]);
        expect(apps.every((a) => a.script === "bun" && a.interpreter === "none")).toBe(true);
        expect(run("").exitCode).not.toBe(0);
        expect(run("other").exitCode).not.toBe(0);
    });
});

import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const envModule = join(import.meta.dir, "../../config/env.ts");
const examplePath = join(import.meta.dir, "../../../.env.example");

// A child process with a clean environment and a clean cwd, so no .env file or inherited variable hides a default.
async function readDefaults(): Promise<{ HOSTNAME: string; REFRESH_COOKIE_NAME: string }> {
    const proc = Bun.spawn(
        [process.execPath, "-e", `const { env } = await import(${JSON.stringify(envModule)}); console.log(JSON.stringify({ HOSTNAME: env.HOSTNAME, REFRESH_COOKIE_NAME: env.REFRESH_COOKIE_NAME }));`],
        {
            cwd: mkdtempSync(join(tmpdir(), "drp-env-")),
            env: { NODE_ENV: "test", DATABASE_URL: "postgresql://local@localhost/drp_test", PASETO_LOCAL_KEY: "0".repeat(64) },
            stdout: "pipe", stderr: "pipe",
        },
    );
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    return JSON.parse(out.trim().split("\n").pop() ?? "{}");
}

describe("env defaults", () => {
    test("HOSTNAME binds IPv4 and the refresh cookie name differs from ERP", async () => {
        expect(await readDefaults()).toEqual({ HOSTNAME: "127.0.0.1", REFRESH_COOKIE_NAME: "DRP-REFRESH-TOKEN" });
    });

    test(".env.example uses the same values", () => {
        const example = readFileSync(examplePath, "utf8");
        expect(example).toMatch(/^HOSTNAME=127\.0\.0\.1$/m);
        expect(example).toMatch(/^REFRESH_COOKIE_NAME=DRP-REFRESH-TOKEN$/m);
    });
});

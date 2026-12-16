import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// TICKETING_SCOPE_ROOT lets a failing-run check read a scratch copy under /tmp.
const ROOT = process.env.TICKETING_SCOPE_ROOT ?? join(import.meta.dir, "../..");
const read = (file: string): string => readFileSync(join(ROOT, file), "utf8");

describe("default ports", () => {
    test("the API listens on 4000 and allows the web origin on 4001", () => {
        const env = read("apps/api/src/config/env.ts");
        expect(env).toMatch(/PORT: port\(\{ default: 4000 \}\)/);
        expect(env).toMatch(/CORS_ORIGINS: str\(\{ default: "http:\/\/localhost:4001" \}\)/);
    });

    test("the web dev script serves on 4001", () => {
        const scripts = JSON.parse(read("apps/web/package.json")).scripts as Record<string, string>;
        expect(scripts.dev).toMatch(/--port 4001(?!\d)/);
    });

    test("the web dev proxy sends /api to the API on 4000", () => {
        const vite = read("apps/web/vite.config.ts");
        expect(vite).toMatch(/'\/api': \{\s*target: 'http:\/\/localhost:4000'/);
    });
});

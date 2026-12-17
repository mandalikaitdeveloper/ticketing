import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getAllPermissionKeys } from "@ticketing/shared/rbac/permissions";
import { PERMISSIONS } from "../../lib/permissions.js";
import { ROUTE_KEY_TABLE } from "../ticket/ticket-route-keys.table.js";
import { scanRouteRegistrations, sourceFiles } from "./route-keys.scan.js";

// README BR18, AC23: every guarded route is in one table with its key and its scope, and no source reads a role.

const idOf = (file: string, method: string, path: string) => `${file} ${method} ${path}`;
const tableFiles = new Set(ROUTE_KEY_TABLE.map((row) => row.file));
const scanned = scanRouteRegistrations();
const REPO_ROOT = join(import.meta.dir, "..", "..", "..", "..", "..");

describe("route-key table (BR18, AC23)", () => {
    test("the table has no duplicate route", () => {
        const ids = ROUTE_KEY_TABLE.map((row) => idOf(row.file, row.method, row.path));
        expect(ids.length).toBe(new Set(ids).size);
    });

    test("every registration of a table file is a row, and every row is a registration", () => {
        const fromFiles = scanned.filter((registration) => tableFiles.has(registration.file)).map((r) => idOf(r.file, r.method, r.path)).sort();
        const fromTable = ROUTE_KEY_TABLE.map((row) => idOf(row.file, row.method, row.path)).sort();
        expect(fromFiles).toEqual(fromTable);
    });

    test("each route guards with exactly the keys of its row, in the right guard function", () => {
        for (const registration of scanned.filter((r) => tableFiles.has(r.file))) {
            const row = ROUTE_KEY_TABLE.find((r) => r.file === registration.file && r.method === registration.method && r.path === registration.path);
            expect(row, idOf(registration.file, registration.method, registration.path)).toBeDefined();
            if (!row) continue;
            expect({ route: idOf(row.file, row.method, row.path), keys: registration.keys }).toEqual({ route: idOf(row.file, row.method, row.path), keys: [...row.keys] });
            expect(registration.guard).toBe(row.keys.length === 1 ? "requirePerm" : "requireAnyPerm");
        }
    });

    test("every key of the table is a leaf of the registry and a registered key", () => {
        const registered = new Set<string>(getAllPermissionKeys());
        const leaves = PERMISSIONS.ticketing as Record<string, string>;
        for (const row of ROUTE_KEY_TABLE) {
            for (const leaf of row.keys) {
                expect(leaves[leaf], `${row.file} uses the unknown leaf ${leaf}`).toBeDefined();
                expect(registered.has(leaves[leaf] as string)).toBe(true);
            }
        }
    });

    test("every other route file of the application has a guard on each route, except me/ (S01 exceptions)", () => {
        const others = scanned.filter((r) => r.file.startsWith("modules/application/") && !tableFiles.has(r.file) && !r.file.includes("/me/"));
        expect(others.length).toBeGreaterThan(0);
        for (const registration of others) expect({ route: idOf(registration.file, registration.method, registration.path), guard: registration.guard !== null }).toEqual({
            route: idOf(registration.file, registration.method, registration.path),
            guard: true,
        });
    });

    test("no key leaf in the table is a role key", () => {
        for (const row of ROUTE_KEY_TABLE) for (const leaf of row.keys) expect(leaf.startsWith("role")).toBe(false);
    });
});

describe("no role in the source (README BR1, BR9)", () => {
    const BANNED = [/\brequireRole\b/, /\bderiveRole\b/, /\bholdsItStaffKey\b/, /\bholds_(requester|it_staff|it_admin)_key\b/, /ticketing:role:/];
    // This guard file and the table name the banned words on purpose in their comments.
    const SELF = new Set([join("apps", "api", "src", "test", "arch", "rbac-keys.arch.test.ts")]);

    test("no source file under apps/ and packages/ uses a role helper, a role flag, or a role key", () => {
        const offenders: string[] = [];
        for (const root of ["apps/api/src", "apps/web/src", "packages/shared/src"]) {
            for (const file of sourceFiles(join(REPO_ROOT, root))) {
                const relativeFile = file.slice(REPO_ROOT.length + 1);
                if (SELF.has(relativeFile)) continue;
                const text = readFileSync(file, "utf8");
                for (const pattern of BANNED) if (pattern.test(text)) offenders.push(`${relativeFile}: ${pattern}`);
            }
        }
        expect(offenders).toEqual([]);
    });
});

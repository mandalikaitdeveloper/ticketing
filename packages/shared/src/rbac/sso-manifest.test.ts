import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getAllPermissions } from "./permissions.ts";
import { permissionLevel } from "./permission-levels.ts";
import { permissionPrerequisites } from "./permission-dependencies.ts";
import { SSO_MANIFEST_APP, buildSsoManifest, renderSsoManifest } from "./sso-manifest.ts";

// The ERP permission manifest of Ticketing (ADR 0011 item 2; ERP docs/integration/sso.md, manifest shape and limits).
const MANIFEST_FILE = join(import.meta.dir, "../../../../docs/integration/ticketing-permissions.json");
const NO_CONTROL_CHARACTERS = /^[^\u0000-\u001f\u007f-\u009f]*$/;

describe("ERP permission manifest", () => {
    const manifest = buildSsoManifest();

    test("has format 1 and the app ticketing", () => {
        expect(manifest.format).toBe(1);
        expect(manifest.app).toBe("ticketing");
        expect(SSO_MANIFEST_APP).toBe("ticketing");
    });

    test("lists every catalog key once, with its description, group, level, and prerequisites", () => {
        expect(manifest.permissions).toEqual(getAllPermissions().map((p) => ({
            key: p.key,
            description: p.description,
            group: p.group,
            level: permissionLevel(p.key),
            depends_on: [...permissionPrerequisites(p.key)],
        })));
    });

    test("lists exactly the 4 foundation keys and the 3 role keys, in the group Peran (AC17)", () => {
        expect(manifest.permissions).toHaveLength(7);
        const roles = manifest.permissions.filter((p) => p.group === "Peran");
        expect(roles.map((p) => [p.key, p.level, p.depends_on])).toEqual([
            ["ticketing:role:requester", "manage", []],
            ["ticketing:role:it-staff", "manage", []],
            ["ticketing:role:it-admin", "full", []],
        ]);
    });

    test("never lists the app access key, which ERP sets itself", () => {
        expect(manifest.permissions.some((p) => p.key.startsWith("sso:"))).toBe(false);
    });

    test("meets the ERP limits", () => {
        const keys = new Set(manifest.permissions.map((p) => p.key));
        expect(manifest.permissions.length).toBeLessThanOrEqual(200);
        expect(keys.size).toBe(manifest.permissions.length);
        for (const p of manifest.permissions) {
            expect(p.key).toMatch(/^ticketing(:[a-z0-9_-]+)+$/);
            expect(p.key.length).toBeLessThanOrEqual(100);
            expect(p.description.length).toBeGreaterThanOrEqual(1);
            expect(p.description.length).toBeLessThanOrEqual(100);
            expect(p.description).toMatch(NO_CONTROL_CHARACTERS);
            expect(p.group.length).toBeGreaterThanOrEqual(1);
            expect(p.group.length).toBeLessThanOrEqual(50);
            expect(p.group).toMatch(NO_CONTROL_CHARACTERS);
            expect(["view", "manage", "full"]).toContain(p.level);
            expect(p.depends_on.length).toBeLessThanOrEqual(20);
            for (const needed of p.depends_on) expect(keys.has(needed)).toBe(true);
            expect(p.depends_on).not.toContain(p.key);
        }
        // ERP counts the file in UTF-8 bytes, not in string code units.
        expect(Buffer.byteLength(renderSsoManifest(manifest), "utf8")).toBeLessThanOrEqual(512 * 1024);
    });

    test("has no dependency cycle", () => {
        const needs = new Map(manifest.permissions.map((p) => [p.key, p.depends_on]));
        const visit = (key: string, path: Set<string>): void => {
            expect(path.has(key)).toBe(false);
            for (const next of needs.get(key) ?? []) visit(next, new Set([...path, key]));
        };
        for (const key of needs.keys()) visit(key, new Set());
    });

    test("the committed file equals the builder output byte for byte", () => {
        expect(readFileSync(MANIFEST_FILE, "utf8")).toBe(renderSsoManifest(buildSsoManifest()));
    });
});

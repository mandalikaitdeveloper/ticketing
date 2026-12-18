import { describe, expect, test } from "bun:test";
import { filterRuntimeFiles, isRuntimeFile } from "../release-manifest.ts";

describe("isRuntimeFile", () => {
    test("keeps the files that build and run the app", () => {
        const kept = [
            "package.json",
            "bun.lock",
            "turbo.json",
            "tsconfig.base.json",
            ".gitignore",
            "deploy.sh",
            "ecosystem.config.cjs",
            "scripts/check-bun-version.ts",
            "apps/api/package.json",
            "apps/api/prisma/schema.prisma",
            "apps/api/prisma/migrations/20260101000000_baseline/migration.sql",
            "apps/api/prisma/migrations/migration_lock.toml",
            "apps/api/prisma.config.ts",
            "apps/api/src/server.ts",
            "apps/api/src/modules/application/me/me.route.ts",
            "apps/web/vite.config.ts",
            "apps/web/public/favicon.ico",
            "apps/web/src/routeTree.gen.ts",
            "apps/web/src/features/ticket/ticket.service.ts",
            "packages/shared/src/index.ts",
            "packages/shared/package.json",
        ];
        for (const path of kept) expect(isRuntimeFile(path)).toBe(true);
    });

    test("excludes docs, agent files, workflows, and other scripts", () => {
        const dropped = [
            "AGENTS.md",
            "CLAUDE.md",
            "GEMINI.md",
            "POLICY.md",
            "docs/deploy.md",
            "docs/plans/2026-12-18-dev-staging-main-release.md",
            ".agents/skills/backend-dev-flow/SKILL.md",
            ".claude/settings.json",
            ".gemini/settings.json",
            ".github/workflows/sop-gate.yml",
            "scripts/release-manifest.ts",
            "scripts/check-workflow.ts",
            "scripts/__tests__/release-manifest.test.ts",
            "apps/api/scripts/check-conventions.ts",
            "apps/api/README.md",
            "apps/api/bunfig.toml",
            "apps/api/prisma/seed-data/README.md",
            "apps/api/docs/errors.md",
            "apps/web/AGENTS.md",
            "apps/web/vitest.config.ts",
            "apps/web/vitest.logic.config.ts",
            "apps/web/vitest.ui.config.ts",
            "apps/web/scripts/check-conventions.ts",
            "packages/shared/scripts/check-conventions.ts",
            ".design-board/index.html",
        ];
        for (const path of dropped) expect(isRuntimeFile(path)).toBe(false);
    });

    test("excludes tests inside an included folder", () => {
        const tests = [
            "apps/api/src/test/preload.ts",
            "apps/api/src/test/ticket/ticket.service.test.ts",
            "apps/api/src/modules/application/me/me.service.test.ts",
            "apps/web/src/test/lib/api.test.ts",
            "apps/web/src/features/ticket/ticket.service.spec.ts",
            "apps/web/src/components/ui/button.test.tsx",
            "packages/shared/src/index.test.ts",
            "packages/shared/src/test/conventions/r009.test.ts",
            "packages/shared/src/lib/__tests__/helper.ts",
        ];
        for (const path of tests) expect(isRuntimeFile(path)).toBe(false);
    });

    test("does not match a folder whose name only contains `test`", () => {
        expect(isRuntimeFile("apps/web/src/features/latest/latest.service.ts")).toBe(true);
        expect(isRuntimeFile("apps/api/src/lib/contest.ts")).toBe(true);
    });
});

describe("filterRuntimeFiles", () => {
    test("keeps the input order", () => {
        expect(filterRuntimeFiles(["docs/a.md", "package.json", "apps/api/src/app.ts", "apps/api/src/test/x.ts"]))
            .toEqual(["package.json", "apps/api/src/app.ts"]);
    });
});

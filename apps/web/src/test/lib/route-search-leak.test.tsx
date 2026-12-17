/** @vitest-environment jsdom */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The router merges the RAW search into what `useSearch` returns: `{ ...rawSearch, ...validated }`.
// A key that `validateSearch` dropped (a bad `search`, `type`, `status`), and any unknown key, stays in it.
// A list hook that re-parses it with a strict schema then throws (QA r2, F3 residual).
const raw = vi.hoisted(() => ({ search: {} as Record<string, unknown> }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    useSearch: () => raw.search,
    useNavigate: () => vi.fn(),
}));

import { useActivityLogTableState } from "@/features/activity-log/use.activity-log";
import { useCategoryTableState } from "@/features/category/use.category";
import { useCalendarState } from "@/features/it-calendar/use.it-calendar";
import { useDepartmentTableState } from "@/features/department/use.department";
import { useHolidayTableState } from "@/features/holiday/use.holiday";
import { useIntegrationClientTableState } from "@/features/integration-client/use.integration-client";
import { useTicketTableState } from "@/features/ticket/use.ticket";

const BAD_SEARCHES: Array<[string, Record<string, unknown>]> = [
    ["a number as the text search (?search=4)", { search: 4 }],
    ["a boolean as the text search (?search=true)", { search: true }],
    ["a decimal as the text search (?search=1.5)", { search: 1.5 }],
    ["an unknown type", { type: "zzz" }],
    ["an unknown status", { status: "zzz" }],
    ["an unknown key", { foo: "bar" }],
    ["a bad page and take", { page: "abc", take: 1000 }],
];

const HOOKS: Array<[string, () => unknown]> = [
    ["useTicketTableState", useTicketTableState],
    ["useHolidayTableState", useHolidayTableState],
    ["useCategoryTableState", useCategoryTableState],
    ["useDepartmentTableState", useDepartmentTableState],
    ["useIntegrationClientTableState", useIntegrationClientTableState],
    ["useActivityLogTableState", useActivityLogTableState],
];

const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

beforeEach(() => { raw.search = {}; });

describe("list hooks read a raw search that holds a bad or unknown key", () => {
    for (const [hookName, hook] of HOOKS) {
        it.each(BAD_SEARCHES)(`${hookName}: ${"%s"} does not throw`, (_name, search) => {
            raw.search = search;
            expect(() => renderHook(() => hook(), { wrapper })).not.toThrow();
        });
    }

    it("the ticket list falls back per key: the bad text search is gone and the valid page stays", () => {
        raw.search = { search: 4, status: "zzz", page: 2 };
        const { result } = renderHook(() => useTicketTableState(), { wrapper });
        expect(result.current.query.search).toBeUndefined();
        expect(result.current.query.status).toBeUndefined();
        expect(result.current.query.page).toBe(2);
    });
});

describe("the IT calendar reads a raw search with an unknown key, a bad view, or a bad date", () => {
    const CALENDAR_BAD: Array<[string, Record<string, unknown>]> = [
        ["an unknown key (?foo=1)", { foo: "1" }],
        ["a bad view (?view=zzz)", { view: "zzz" }],
        ["a bad date (?date=2027-13-40)", { date: "2027-13-40" }],
        ["a number as the date", { date: 4 }],
        ["a bad staff id and label", { staff_id: "x", label: "zzz" }],
    ];

    it.each(CALENDAR_BAD)("%s does not throw and falls back to the defaults", (_name, search) => {
        raw.search = search;
        const { result } = renderHook(() => useCalendarState(), { wrapper });
        expect(result.current.search.view).toBe("month");
        expect(result.current.search.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(result.current.search).not.toHaveProperty("foo");
    });

    it("keeps a valid view and date next to an unknown key", () => {
        raw.search = { foo: "1", view: "week", date: "2027-01-13" };
        const { result } = renderHook(() => useCalendarState(), { wrapper });
        expect(result.current.search).toMatchObject({ view: "week", date: "2027-01-13" });
    });
});

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === "test" ? [] : sourceFiles(path);
        return /\.(ts|tsx)$/.test(name) && !name.endsWith(".gen.ts") ? [path] : [];
    });
}

describe("source guard", () => {
    it("no screen parses the raw useSearch result with a schema directly (use searchOrDefaults)", () => {
        const offenders = sourceFiles(join(__dirname, "../..")).filter((file) => {
            const text = readFileSync(file, "utf8");
            if (!/\buseSearch\(/.test(text)) return false;
            // Both forms: `Schema.parse(useSearch(...))` and a variable that holds the result, parsed on the next line.
            return /Schema\.parse\(\s*(?:Route\.)?useSearch\(/.test(text) || /\b\w*Schema\.parse\(/.test(text);
        });
        expect(offenders.map((file) => file.slice(join(__dirname, "../..").length + 1))).toEqual([]);
    });
});

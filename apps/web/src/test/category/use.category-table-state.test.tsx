/** @vitest-environment jsdom */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const navigateMock = vi.fn();
let searchState: Record<string, unknown> = {};
vi.mock("@tanstack/react-router", () => ({
    useNavigate: () => navigateMock,
    useSearch: () => searchState,
}));

import { useCategoryTableState } from "@/features/category/use.category";

beforeEach(() => { navigateMock.mockReset(); searchState = {}; });

describe("useCategoryTableState", () => {
    test("the default tab is Semua", () => {
        const { result } = renderHook(() => useCategoryTableState());
        expect(result.current.status).toBe("all");
    });

    test("the status of the URL selects the tab", () => {
        searchState = { status: "inactive" };
        const { result } = renderHook(() => useCategoryTableState());
        expect(result.current.status).toBe("inactive");
    });

    test("an unknown status falls back to Semua", () => {
        searchState = { status: "zzz" };
        const { result } = renderHook(() => useCategoryTableState());
        expect(result.current.status).toBe("all");
    });

    test("setStatus writes the status into the URL search", () => {
        const { result } = renderHook(() => useCategoryTableState());
        result.current.setStatus("active");
        const arg = navigateMock.mock.calls[0]?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> };
        expect(arg.search({})).toEqual({ status: "active" });
    });
});

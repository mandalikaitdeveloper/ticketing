/** @vitest-environment jsdom */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const navigateMock = vi.fn();
let searchState: Record<string, unknown> = {};
vi.mock("@tanstack/react-router", () => ({
    useNavigate: () => navigateMock,
    useSearch: () => searchState,
}));

import { useHolidayTableState } from "@/features/holiday/use.holiday";

beforeEach(() => { navigateMock.mockReset(); searchState = {}; });

describe("useHolidayTableState", () => {
    test("without a year in the URL the query asks for no year (the server answers the current year)", () => {
        const { result } = renderHook(() => useHolidayTableState());
        expect(result.current.queryParams).toEqual({});
    });

    test("the year of the URL goes to the query", () => {
        searchState = { year: 2027 };
        const { result } = renderHook(() => useHolidayTableState());
        expect(result.current.queryParams).toEqual({ year: 2027 });
    });

    test("setYear writes the year into the URL search", () => {
        const { result } = renderHook(() => useHolidayTableState());
        result.current.setYear(2028);
        const arg = navigateMock.mock.calls[0]?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> };
        expect(arg.search({})).toEqual({ year: 2028 });
    });
});

import { beforeEach, describe, expect, test, vi } from "vitest";

const requirePermissionMock = vi.fn();
vi.mock("@/features/auth/require-permission", () => ({ requirePermission: (...args: unknown[]) => requirePermissionMock(...args) }));
vi.mock("@/features/holiday/components", () => ({ HolidayPage: () => null }));
vi.mock("@/features/holiday/holiday.queries", () => ({
    holidayQueries: { list: (params: unknown) => ({ queryKey: ["holiday", "list", params] }) },
}));

import { Route } from "@/app/(application)/holiday/index";

type RouteOptions = {
    beforeLoad: (args: { context: { store: unknown } }) => void;
    validateSearch: (search: unknown) => unknown;
    loaderDeps: (args: { search: unknown }) => unknown;
    loader: (args: { context: { queryClient: { query: (options: unknown) => unknown } }; deps: { search: unknown } }) => unknown;
};
const options = Route.options as unknown as RouteOptions;

beforeEach(() => requirePermissionMock.mockReset());

describe("holiday route", () => {
    test("the guard needs the holiday read key (rbac ui.md → Menu)", () => {
        const store = {};
        options.beforeLoad({ context: { store } });
        expect(requirePermissionMock).toHaveBeenCalledWith(store, "ticketing:holiday:read");
    });

    test("validateSearch takes a numeric year, also from a string", () => {
        expect(options.validateSearch({ year: 2027 })).toEqual({ year: 2027 });
        expect(options.validateSearch({ year: "2027" })).toEqual({ year: 2027 });
        expect(options.validateSearch({})).toEqual({});
    });

    test("validateSearch drops a year that is not a whole number instead of failing the page (F3)", () => {
        expect(options.validateSearch({ year: "2027.5" })).toEqual({});
        expect(options.validateSearch({ year: "abc" })).toEqual({});
    });

    test("the loader reads the list of the year in the URL", () => {
        const query = vi.fn();
        options.loader({ context: { queryClient: { query } }, deps: { search: { year: 2027 } } });
        expect(query).toHaveBeenCalledWith({ queryKey: ["holiday", "list", { year: 2027 }], staleTime: "static" });
    });
});

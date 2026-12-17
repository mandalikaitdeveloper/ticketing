import { isRedirect } from "@tanstack/react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ApiClientError } from "@/lib/api";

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

    // R3-1: the API accepts the previous, the current, and the next two years. Another year in the URL (?year=1900,
    // ?year=99999) is a bad param: open the current year like any other bad search value, not the error page.
    test.each([1900, 99999])("the server refuses year %i: the loader redirects to the page without a year (R3-1)", async (year) => {
        const query = vi.fn().mockRejectedValue(new ApiClientError(422, "Tahun tidak tersedia.", { code: "VALIDATION_ERROR" }));
        const thrown = await Promise.resolve(options.loader({ context: { queryClient: { query } }, deps: { search: { year } } })).catch((error: unknown) => error);
        expect(isRedirect(thrown)).toBe(true);
        expect((thrown as { options: { to: string; search: unknown } }).options).toMatchObject({ to: "/holiday", search: {} });
    });

    test("another failure of the list still reaches the error page", async () => {
        const query = vi.fn().mockRejectedValue(new ApiClientError(500, "x"));
        await expect(Promise.resolve(options.loader({ context: { queryClient: { query } }, deps: { search: { year: 2027 } } }))).rejects.toBeInstanceOf(ApiClientError);
    });

    test("a refusal without a year in the URL is not turned into a redirect (no loop)", async () => {
        const query = vi.fn().mockRejectedValue(new ApiClientError(422, "Tahun tidak tersedia."));
        await expect(Promise.resolve(options.loader({ context: { queryClient: { query } }, deps: { search: {} } }))).rejects.toBeInstanceOf(ApiClientError);
    });
});

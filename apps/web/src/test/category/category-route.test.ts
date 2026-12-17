import { beforeEach, describe, expect, test, vi } from "vitest";

const requirePermissionMock = vi.fn();
vi.mock("@/features/auth/require-permission", () => ({ requirePermission: (...args: unknown[]) => requirePermissionMock(...args) }));
vi.mock("@/features/category/components", () => ({ CategoryPage: () => null }));
vi.mock("@/features/category/category.queries", () => ({
    categoryQueries: { list: () => ({ queryKey: ["category", "list"] }) },
}));

import { Route } from "@/app/(application)/category/index";

type RouteOptions = {
    beforeLoad: (args: { context: { store: unknown } }) => void;
    validateSearch: (search: unknown) => unknown;
    loader: (args: { context: { queryClient: { ensureQueryData: (options: unknown) => unknown } } }) => unknown;
};
const options = Route.options as unknown as RouteOptions;

beforeEach(() => requirePermissionMock.mockReset());

describe("category route", () => {
    test("the guard needs the category manage key, not the form list key (rbac ui.md → Menu)", () => {
        const store = {};
        options.beforeLoad({ context: { store } });
        expect(requirePermissionMock).toHaveBeenCalledWith(store, "ticketing:category:manage");
    });

    test("validateSearch takes a known status and drops an unknown one", () => {
        expect(options.validateSearch({ status: "active" })).toEqual({ status: "active" });
        expect(options.validateSearch({ status: "zzz" })).toEqual({});
        expect(options.validateSearch({})).toEqual({});
    });

    test("the loader reads the one bounded list", () => {
        const ensureQueryData = vi.fn();
        options.loader({ context: { queryClient: { ensureQueryData } } });
        expect(ensureQueryData).toHaveBeenCalledWith({ queryKey: ["category", "list"] });
    });
});

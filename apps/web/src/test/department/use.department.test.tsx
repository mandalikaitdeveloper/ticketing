/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import { notificationAtom } from "@/shared/store";
import { DEPARTMENT_KEY, departmentQueries } from "@/features/department/department.queries";
import * as service from "@/features/department/department.service";
import { useDepartments, useDepartmentTableState, useFormDepartment } from "@/features/department/use.department";

const router = vi.hoisted(() => ({ navigate: vi.fn(), search: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    useNavigate: () => router.navigate,
    useSearch: () => router.search(),
}));
vi.mock("@/features/department/department.service", () => ({ list: vi.fn(), rename: vi.fn() }));
afterEach(() => vi.clearAllMocks());

const params = { page: 1, take: 20 };
const oldDepartment = { id: "dept-1", slug: "gudang", display_name: "Lama", created_at: new Date(0) };
const savedDepartment = { ...oldDepartment, display_name: "Gudang Barat" };
const response = { items: [oldDepartment], total: 1, page: 1, take: 20, query: params };

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    const wrapper = ({ children }: { children: ReactNode }) => (
        <Provider store={store}><QueryClientProvider client={client}>{children}</QueryClientProvider></Provider>
    );
    return { client, store, wrapper };
}

describe("department hooks", () => {
    it("loads the requested page and search", async () => {
        vi.mocked(service.list).mockResolvedValueOnce(response);
        const { wrapper } = setup();
        const query = { page: 2, take: 20, search: "gudang" };
        const { result } = renderHook(() => useDepartments(query), { wrapper });

        await waitFor(() => expect(result.current.data).toEqual(response));
        expect(service.list).toHaveBeenCalledExactlyOnceWith(query);
    });

    it("applies the confirmed name, removes it from a stale filtered page, and invalidates the list", async () => {
        const { wrapper, client, store } = setup();
        const filtered = { ...params, search: "lama" };
        const key = departmentQueries.list(params).queryKey;
        const filteredKey = departmentQueries.list(filtered).queryKey;
        client.setQueryData(key, response);
        client.setQueryData(filteredKey, { ...response, query: filtered });
        const invalidate = vi.spyOn(client, "invalidateQueries");
        vi.mocked(service.rename).mockResolvedValueOnce(savedDepartment);
        const { result } = renderHook(() => useFormDepartment("gudang"), { wrapper });

        await act(() => result.current.mutateAsync({ display_name: "Gudang Barat" }));

        expect(service.rename).toHaveBeenCalledExactlyOnceWith("gudang", { display_name: "Gudang Barat" });
        expect(client.getQueryData(key)).toMatchObject({ items: [savedDepartment] });
        expect(client.getQueryData(filteredKey)).toMatchObject({ items: [], total: 0 });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: [DEPARTMENT_KEY], type: "all" });
        expect(store.get(notificationAtom)).toMatchObject({ message: "Nama departemen disimpan" });
    });

    it.each([404, 422])("passes the %s error to the form", async (status) => {
        const { wrapper } = setup();
        const error = new ApiClientError(status, "Request failed");
        vi.mocked(service.rename).mockRejectedValueOnce(error);
        const { result } = renderHook(() => useFormDepartment("gudang"), { wrapper });

        await act(async () => {
            await expect(result.current.mutateAsync({ display_name: "Gudang" })).rejects.toBe(error);
        });
    });

    it("reads deep links and resets the page when page size or search changes", async () => {
        router.search.mockReturnValue({ search: "lama", page: 3, take: 20 });
        const { result } = renderHook(useDepartmentTableState);
        expect(result.current.queryParams).toEqual({ search: "lama", page: 3, take: 20 });
        act(() => { void result.current.setPage(4); });
        act(() => { void result.current.setPageSize(50); });
        act(() => result.current.setSearch(" baru "));
        await waitFor(() => expect(router.navigate).toHaveBeenCalledTimes(3));

        const current = { search: "lama", page: 3, take: 20 };
        expect(router.navigate.mock.calls.map(([options]) => options.search(current))).toEqual([
            { search: "lama", page: 4, take: 20 },
            { search: "lama", page: 1, take: 50 },
            { search: "baru", page: 1, take: 20 },
        ]);
    });
});

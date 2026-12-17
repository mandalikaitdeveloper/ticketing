/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QueryDepartmentDTO, ResponseDepartmentDTO } from "@ticketing/shared/department/department.schema";
import { DepartmentList } from "@/features/department/components";
import * as service from "@/features/department/department.service";
import { currentUserAtom } from "@/features/auth/auth.store";
import { ApiClientError } from "@/lib/api";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";

const router = vi.hoisted(() => ({ navigate: vi.fn(), search: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    useNavigate: () => router.navigate,
    useSearch: () => router.search(),
}));
vi.mock("@/features/department/department.service", () => ({ list: vi.fn(), rename: vi.fn() }));
afterEach(() => vi.resetAllMocks());

const department = { id: "d1", slug: "gudang", display_name: null, created_at: new Date(0) };

function setup(query: QueryDepartmentDTO = { page: 1, take: 20 }, admin = true) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions: admin ? [PERMISSIONS.ticketing.departmentManage] : [] }));
    router.search.mockReturnValue(query);
    render(<Provider store={store}><QueryClientProvider client={client}><DepartmentList /></QueryClientProvider></Provider>);
}

function response(items: ResponseDepartmentDTO[], query: QueryDepartmentDTO = { page: 1, take: 20 }, total = items.length) {
    return { items, total, page: query.page, take: query.take, query };
}

describe("department list", () => {
    it("shows the slug, missing name status, and rename action", async () => {
        vi.mocked(service.list).mockResolvedValueOnce(response([department]));
        setup();

        expect(await screen.findByText("gudang")).toBeTruthy();
        expect(screen.getByText("Belum Diberi Nama")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Ubah Nama gudang" })).toBeTruthy();
    });

    it("does not expose rename controls without the IT Admin grant", async () => {
        vi.mocked(service.list).mockResolvedValueOnce(response([department]));
        setup(undefined, false);

        expect(await screen.findByText("gudang")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Ubah Nama/ })).toBeNull();
    });

    it.each([
        [undefined, "Belum ada departemen"],
        ["tidak ada", "Departemen tidak ditemukan"],
    ])("shows the correct empty state for search=%s", async (search, heading) => {
        const query = { page: 1, take: 20, search };
        vi.mocked(service.list).mockResolvedValueOnce(response([], query));
        setup(query);

        expect(await screen.findByText(heading)).toBeTruthy();
    });

    it("offers a retry without exposing backend error text", async () => {
        vi.mocked(service.list).mockRejectedValueOnce(new ApiClientError(500, "Internal diagnostic"))
            .mockResolvedValueOnce(response([department]));
        setup();

        expect(await screen.findByText("Departemen tidak dapat dimuat")).toBeTruthy();
        expect(screen.queryByText("Internal diagnostic")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(await screen.findByText("gudang")).toBeTruthy();
    });

    it("allows recovery from an empty deep-linked page", async () => {
        const query = { page: 3, take: 20 };
        vi.mocked(service.list).mockResolvedValueOnce(response([], query, 21));
        setup(query);

        fireEvent.click(await screen.findByRole("button", { name: "Kembali ke halaman 2" }));
        expect(router.navigate.mock.lastCall?.[0].search(query)).toEqual({ page: 2, take: 20 });
    });
});

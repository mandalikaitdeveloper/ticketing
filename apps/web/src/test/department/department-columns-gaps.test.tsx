/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DepartmentList } from "@/features/department/components";
import * as service from "@/features/department/department.service";
import { currentUserAtom } from "@/features/auth/auth.store";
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

describe("department list columns", () => {
    it("AC18: each row shows the slug and the display name only, with no head or backup column", async () => {
        const query = { page: 1, take: 20 };
        vi.mocked(service.list).mockResolvedValueOnce({
            items: [{ id: "d1", slug: "gudang", display_name: "Gudang Pusat", created_at: new Date(0) }],
            total: 1, page: 1, take: 20, query,
        });
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const store = createStore();
        store.set(currentUserAtom, makeSession({ permissions: [PERMISSIONS.ticketing.departmentManage] }));
        router.search.mockReturnValue(query);
        render(<Provider store={store}><QueryClientProvider client={client}><DepartmentList /></QueryClientProvider></Provider>);

        expect(await screen.findByText("Gudang Pusat")).toBeTruthy();
        expect(screen.getByText("gudang")).toBeTruthy();
        const headers = screen.getAllByRole("columnheader").map((header) => header.textContent?.trim());
        expect(headers).toEqual(["Departemen", "Status", "Aksi"]);
        const row = screen.getAllByRole("row")[1];
        expect(within(row).getAllByRole("cell")).toHaveLength(3);
        expect(screen.queryByText(/Kepala|Cadangan|Head|Backup/i)).toBeNull();
    });
});

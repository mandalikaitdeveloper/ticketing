/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseOutletDetailDTO } from "@ticketing/shared/outlet/outlet.schema";
import { ApiClientError } from "@/lib/api";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";

// FQ03: a component test mocks the feature hook module, the boundary below the component.
type DetailState = {
    data: ResponseOutletDetailDTO | undefined;
    error: unknown;
    isError: boolean;
    isLoading: boolean;
    isFetching: boolean;
    refetch: () => Promise<unknown>;
};
let detailState: DetailState;
let access: "pending" | "allowed" | "denied";
let codeParam = "OUT-001";
const useDetailMock = vi.fn();
const invalidate = vi.fn();

vi.mock("@/features/outlet/use.outlet", () => ({
    useOutletAccess: () => access,
    useOutletDetail: (...args: unknown[]) => {
        useDetailMock(...args);
        return detailState;
    },
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return {
        ...actual,
        useParams: () => ({ code: codeParam }),
        useRouter: () => ({ invalidate }),
        Link: ({ children, to, params }: { children: ReactNode; to: string; params?: { slug: string } }) => (
            <a href={params ? to.replace("$slug", params.slug) : to}>{children}</a>
        ),
    };
});

import { OutletDetailPage } from "@/features/outlet/components/detail";

const detail = (overrides: Partial<ResponseOutletDetailDTO> = {}): ResponseOutletDetailDTO => ({
    slug: "outlet-satu",
    code: "OUT-001",
    name: "Outlet Satu",
    type: "POPUP",
    phone: "021-555",
    address: "Jl. Mall No. 1, Jakarta",
    latitude: -6.2,
    longitude: 106.8,
    created_at: new Date("2026-10-01T03:00:00.000Z"),
    updated_at: new Date("2026-11-01T03:00:00.000Z"),
    suppliers: [
        { slug: "gudang-jakarta", name: "Gudang Jakarta", priority: 1 },
        { slug: "gudang-bandung", name: "Gudang Bandung", priority: 2 },
    ],
    ...overrides,
});

const state = (overrides: Partial<DetailState> = {}): DetailState => ({
    data: detail(),
    error: null,
    isError: false,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn().mockResolvedValue(undefined),
    ...overrides,
});

const failed = (error: unknown): DetailState => state({ data: undefined, isError: true, error });

// The real permission hooks run: the link gate reads the session of the store.
const renderPage = (permissions: string[] = [PERMISSIONS.ticketing.outletRead, PERMISSIONS.ticketing.warehouseRead]) => {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions, is_system: false }));
    return render(
        <Provider store={store}>
            <OutletDetailPage />
        </Provider>,
    );
};

beforeEach(() => {
    access = "allowed";
    codeParam = "OUT-001";
    detailState = state();
});

afterEach(() => {
    vi.clearAllMocks();
});

describe("OutletDetailPage object page", () => {
    it("shows the outlet name as the only h1, with a way back to the list", () => {
        renderPage();
        expect(screen.getAllByRole("heading", { level: 1 }).map((heading) => heading.textContent)).toEqual(["Outlet Satu"]);
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" }).getAttribute("href")).toBe("/outlet");
    });

    it("shows code, slug, Aktif, and the type badge in the header (AC3)", () => {
        renderPage();
        const header = within(screen.getByRole("banner"));
        expect(header.getByText("OUT-001")).toBeTruthy();
        expect(header.getByText("outlet-satu")).toBeTruthy();
        expect(header.getByText("Aktif")).toBeTruthy();
        expect(header.getByText("Pop-up")).toBeTruthy();
    });

    it("shows the five key facts: Telepon, Koordinat, Alamat, Dibuat, Diperbarui (AC3)", () => {
        renderPage();
        for (const label of ["Telepon", "Koordinat", "Alamat", "Dibuat", "Diperbarui"]) {
            expect(screen.getByText(label)).toBeTruthy();
        }
        expect(screen.getByText("021-555")).toBeTruthy();
        expect(screen.getByText("-6.2, 106.8")).toBeTruthy();
        expect(screen.getByText("Jl. Mall No. 1, Jakarta")).toBeTruthy();
        expect(screen.getByText(/1 Okt 2026/)).toBeTruthy();
        expect(screen.getByText(/1 Nov 2026/)).toBeTruthy();
    });

    it("shows a dash for an empty phone, address, and incomplete coordinates", () => {
        detailState = state({ data: detail({ phone: null, address: null, latitude: null, longitude: 106.8 }) });
        renderPage();
        expect(screen.getAllByText("–")).toHaveLength(3);
    });

    it("shows no updated_by, no stock card, and no trash status (BR12, BR9)", () => {
        renderPage();
        expect(screen.queryByText(/updated_by|Diperbarui Oleh|Kartu Stok|trash/i)).toBeNull();
    });

    it("reads the outlet of the route code for an allowed user", () => {
        codeParam = "OUT-002";
        renderPage();
        expect(useDetailMock.mock.calls[0]).toEqual(["OUT-002", { enabled: true }]);
    });
});

describe("OutletDetailPage supplying warehouses (AC18, AC23, AC24)", () => {
    it("lists each supplier with its priority in the order the API sends (AC18)", () => {
        renderPage();
        expect(screen.getByRole("heading", { level: 2, name: "Gudang Pemasok (2)" })).toBeTruthy();
        expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
            "Gudang JakartaPrioritas 1",
            "Gudang BandungPrioritas 2",
        ]);
    });

    it("links each supplier name to /warehouse/$slug with the warehouse read key (AC23)", () => {
        renderPage([PERMISSIONS.ticketing.outletRead, PERMISSIONS.ticketing.warehouseRead]);
        expect(screen.getByRole("link", { name: "Gudang Jakarta" }).getAttribute("href")).toBe("/warehouse/gudang-jakarta");
        expect(screen.getByRole("link", { name: "Gudang Bandung" }).getAttribute("href")).toBe("/warehouse/gudang-bandung");
    });

    it("shows plain text for the suppliers without the warehouse read key (AC24)", () => {
        renderPage([PERMISSIONS.ticketing.outletRead]);
        expect(screen.getByText("Gudang Jakarta")).toBeTruthy();
        expect(screen.getByText("Gudang Bandung")).toBeTruthy();
        expect(screen.queryByRole("link", { name: /Gudang/ })).toBeNull();
        expect(screen.getAllByRole("listitem")).toHaveLength(2);
    });

    it("links the suppliers for a wildcard super-admin", () => {
        renderPage(["*"]);
        expect(screen.getAllByRole("link", { name: /Gudang/ })).toHaveLength(2);
    });

    it("shows Belum ada gudang pemasok. when the outlet has no supplier", () => {
        detailState = state({ data: detail({ suppliers: [] }) });
        renderPage();
        expect(screen.getByRole("heading", { level: 2, name: "Gudang Pemasok (0)" })).toBeTruthy();
        expect(screen.getByText("Belum ada gudang pemasok.")).toBeTruthy();
        expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    });
});

describe("OutletDetailPage states", () => {
    it("shows the header and key-fact skeleton while loading", () => {
        detailState = state({ data: undefined, isLoading: true, isFetching: true });
        const { container } = renderPage();
        expect(container.querySelector("[aria-hidden=true]")).toBeTruthy();
        expect(screen.queryByText("Outlet Tidak Ditemukan")).toBeNull();
        expect(screen.queryByText("Outlet Gagal Dimuat")).toBeNull();
    });

    it("shows Outlet Tidak Ditemukan with Kembali ke Daftar and no data for a 404 (AC17)", () => {
        detailState = failed(new ApiClientError(404, "Outlet tidak ditemukan"));
        renderPage();
        expect(screen.getByText("Outlet Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" })).toBeTruthy();
        expect(screen.queryByText("Outlet Satu")).toBeNull();
        expect(screen.queryByText("Gudang Pemasok", { exact: false })).toBeNull();
    });

    it("shows Outlet Tidak Ditemukan with no Coba Lagi for a 422 of an invalid code (AC17)", () => {
        codeParam = "..";
        detailState = failed(new ApiClientError(422, "Validation failed"));
        renderPage();
        expect(screen.getByText("Outlet Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
        expect(screen.queryByText("Outlet Gagal Dimuat")).toBeNull();
    });

    it("shows the failure Alert with Coba Lagi that repeats the detail read (AC22)", () => {
        detailState = failed(new ApiClientError(503, "ERP tidak tersedia"));
        renderPage();
        expect(screen.getByText("Outlet Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText("ERP tidak tersedia")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(detailState.refetch).toHaveBeenCalledTimes(1);
    });
});

describe("OutletDetailPage access (AC5)", () => {
    it("shows a skeleton and sends no request while the user is not loaded", () => {
        access = "pending";
        renderPage();
        expect(useDetailMock.mock.calls[0]).toEqual(["OUT-001", { enabled: false }]);
        expect(screen.queryByText("Akses Ditolak")).toBeNull();
    });

    it("shows Akses Ditolak and hides the data for a user without the key", () => {
        access = "denied";
        renderPage([]);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Outlet Satu")).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
        expect(useDetailMock.mock.calls[0]).toEqual(["OUT-001", { enabled: false }]);
    });

    it("shows Akses Ditolak when the API answers 403, with no retry", () => {
        detailState = failed(new ApiClientError(403, "Forbidden"));
        renderPage();
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows the same Akses Ditolak view for a 401", () => {
        detailState = failed(new ApiClientError(401, "Unauthorized"));
        renderPage();
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
    });
});

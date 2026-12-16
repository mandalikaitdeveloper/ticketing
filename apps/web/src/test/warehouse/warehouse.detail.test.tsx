/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseWarehouseDetailDTO } from "@ticketing/shared/warehouse/warehouse.schema";
import { ApiClientError } from "@/lib/api";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";
import { PERMISSIONS } from "@/shared/permissions";

// FQ03: a component test mocks the feature hook module, the boundary below the component.
type DetailState = {
    data: ResponseWarehouseDetailDTO | undefined;
    error: unknown;
    isError: boolean;
    isLoading: boolean;
    isFetching: boolean;
    refetch: () => Promise<unknown>;
};
let detailState: DetailState;
let access: "pending" | "allowed" | "denied";
let slugParam = "gudang-jakarta";
const useDetailMock = vi.fn();
const invalidate = vi.fn();

vi.mock("@/features/warehouse/use.warehouse", () => ({
    useWarehouseAccess: () => access,
    useWarehouseDetail: (...args: unknown[]) => {
        useDetailMock(...args);
        return detailState;
    },
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return {
        ...actual,
        useParams: () => ({ slug: slugParam }),
        useRouter: () => ({ invalidate }),
        Link: ({ children, to, params }: { children: ReactNode; to: string; params?: { code: string } }) => (
            <a href={params ? to.replace("$code", params.code) : to}>{children}</a>
        ),
    };
});

import { WarehouseDetailPage } from "@/features/warehouse/components/detail";

const detail = (overrides: Partial<ResponseWarehouseDetailDTO> = {}): ResponseWarehouseDetailDTO => ({
    slug: "gudang-jakarta",
    name: "Gudang Jakarta",
    type: ["FINISH_GOODS", "RAW_MATERIAL"],
    stock_role: "QC_INCOMING",
    address: "Jl. Industri No. 1, Jakarta",
    latitude: -6.2,
    longitude: 106.8,
    created_at: new Date("2026-10-01T03:00:00.000Z"),
    updated_at: new Date("2026-11-01T03:00:00.000Z"),
    outlets: [
        { slug: "alfa", code: "OUT-A", name: "Alfa", type: "RETAIL", priority: 1 },
        { slug: "zeta", code: "OUT-Z", name: "Zeta", type: "POPUP", priority: 2 },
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

beforeEach(() => {
    access = "allowed";
    slugParam = "gudang-jakarta";
    detailState = state();
});

afterEach(() => {
    vi.clearAllMocks();
});

describe("WarehouseDetailPage object page", () => {
    it("shows the warehouse name as the only h1, with a way back to the list", () => {
        render(<WarehouseDetailPage />);
        expect(screen.getAllByRole("heading", { level: 1 }).map((heading) => heading.textContent)).toEqual([
            "Gudang Jakarta",
        ]);
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" }).getAttribute("href")).toBe("/warehouse");
    });

    it("shows slug, Aktif, type badges, and the stock role badge in the header (AC3)", () => {
        render(<WarehouseDetailPage />);
        const header = within(screen.getByRole("banner"));
        expect(header.getByText("gudang-jakarta")).toBeTruthy();
        expect(header.getByText("Aktif")).toBeTruthy();
        expect(header.getByText("Finished Goods")).toBeTruthy();
        expect(header.getByText("Raw Material")).toBeTruthy();
        expect(header.getByText("QC Incoming")).toBeTruthy();
    });

    it("shows the four key facts: Alamat, Koordinat, Dibuat, Diperbarui (AC3)", () => {
        render(<WarehouseDetailPage />);
        const labels = ["Alamat", "Koordinat", "Dibuat", "Diperbarui"];
        for (const label of labels) expect(screen.getByText(label)).toBeTruthy();
        expect(screen.getByText("Jl. Industri No. 1, Jakarta")).toBeTruthy();
        expect(screen.getByText("-6.2, 106.8")).toBeTruthy();
        expect(screen.getByText(/1 Okt 2026/)).toBeTruthy();
        expect(screen.getByText(/1 Nov 2026/)).toBeTruthy();
    });

    it("shows a dash for a missing address and incomplete coordinates", () => {
        detailState = state({ data: detail({ address: null, latitude: null, longitude: 106.8 }) });
        render(<WarehouseDetailPage />);
        expect(screen.getAllByText("-")).toHaveLength(2);
    });

    it("shows no updated_by", () => {
        render(<WarehouseDetailPage />);
        expect(screen.queryByText(/updated_by|Diperbarui Oleh/i)).toBeNull();
    });

    it("reads the warehouse of the route slug for an allowed user", () => {
        slugParam = "gudang-bandung";
        render(<WarehouseDetailPage />);
        expect(useDetailMock.mock.calls[0]).toEqual(["gudang-bandung", { enabled: true }]);
    });
});

// The real permission hooks run: the outlet link gate reads the session of the store.
const renderWithPermissions = (permissions: string[]) => {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions, is_system: false }));
    return render(
        <Provider store={store}>
            <WarehouseDetailPage />
        </Provider>,
    );
};

describe("WarehouseDetailPage supplied outlets (AC18, AC23, AC24)", () => {
    it("lists each outlet with type, name, code, and priority in the order the API sends (AC18)", () => {
        renderWithPermissions([PERMISSIONS.ticketing.warehouseRead, PERMISSIONS.ticketing.outletRead]);
        expect(screen.getByRole("heading", { level: 2, name: "Outlet Yang Disuplai (2)" })).toBeTruthy();
        const items = screen.getAllByRole("listitem");
        expect(items.map((item) => item.textContent)).toEqual([
            "RetailAlfaOUT-APrioritas 1",
            "Pop-upZetaOUT-ZPrioritas 2",
        ]);
    });

    it("links each outlet name to /outlet/$code from outlets[].code with the outlet read key (AC23)", () => {
        renderWithPermissions([PERMISSIONS.ticketing.warehouseRead, PERMISSIONS.ticketing.outletRead]);
        expect(screen.getByRole("link", { name: "Alfa" }).getAttribute("href")).toBe("/outlet/OUT-A");
        expect(screen.getByRole("link", { name: "Zeta" }).getAttribute("href")).toBe("/outlet/OUT-Z");
    });

    it("shows plain text for the outlet names without the outlet read key (AC24)", () => {
        renderWithPermissions([PERMISSIONS.ticketing.warehouseRead]);
        expect(screen.getByText("Alfa")).toBeTruthy();
        expect(screen.getByText("Zeta")).toBeTruthy();
        expect(screen.queryByRole("link", { name: /Alfa|Zeta/ })).toBeNull();
        expect(screen.getAllByRole("listitem")).toHaveLength(2);
    });

    it("keeps the type, code, and priority outside the link", () => {
        renderWithPermissions([PERMISSIONS.ticketing.warehouseRead, PERMISSIONS.ticketing.outletRead]);
        expect(screen.getByRole("link", { name: "Alfa" }).textContent).toBe("Alfa");
    });

    it("links the outlets for a wildcard super-admin", () => {
        renderWithPermissions(["*"]);
        expect(screen.getAllByRole("link", { name: /Alfa|Zeta/ })).toHaveLength(2);
    });

    it("shows Belum menyuplai outlet. when the warehouse supplies none", () => {
        detailState = state({ data: detail({ outlets: [] }) });
        render(<WarehouseDetailPage />);
        expect(screen.getByRole("heading", { level: 2, name: "Outlet Yang Disuplai (0)" })).toBeTruthy();
        expect(screen.getByText("Belum menyuplai outlet.")).toBeTruthy();
        expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    });
});

describe("WarehouseDetailPage states", () => {
    it("shows the header and key-fact skeleton while loading", () => {
        detailState = state({ data: undefined, isLoading: true, isFetching: true });
        const { container } = render(<WarehouseDetailPage />);
        expect(container.querySelector("[aria-hidden=true]")).toBeTruthy();
        expect(screen.queryByText("Gudang Tidak Ditemukan")).toBeNull();
        expect(screen.queryByText("Gudang Gagal Dimuat")).toBeNull();
    });

    it("shows Gudang Tidak Ditemukan with Kembali ke Daftar and no data for a 404 (AC17)", () => {
        detailState = failed(new ApiClientError(404, "Gudang tidak ditemukan"));
        render(<WarehouseDetailPage />);
        expect(screen.getByText("Gudang Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" })).toBeTruthy();
        expect(screen.queryByText("Gudang Jakarta")).toBeNull();
        expect(screen.queryByText("Outlet Yang Disuplai", { exact: false })).toBeNull();
    });

    it("shows Gudang Tidak Ditemukan with Kembali ke Daftar and no Coba Lagi for a 422 of an invalid slug (N1)", () => {
        slugParam = "Gudang Jakarta!";
        detailState = failed(new ApiClientError(422, "Validation failed"));
        render(<WarehouseDetailPage />);
        expect(screen.getByText("Gudang Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
        expect(screen.queryByText("Gudang Gagal Dimuat")).toBeNull();
    });

    it("shows the failure Alert with Coba Lagi that repeats the detail read (AC22)", () => {
        detailState = failed(new ApiClientError(503, "ERP tidak tersedia"));
        render(<WarehouseDetailPage />);
        expect(screen.getByText("Gudang Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText("ERP tidak tersedia")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(detailState.refetch).toHaveBeenCalledTimes(1);
    });
});

describe("WarehouseDetailPage access (AC5)", () => {
    it("shows a skeleton and sends no request while the user is not loaded", () => {
        access = "pending";
        render(<WarehouseDetailPage />);
        expect(useDetailMock.mock.calls[0]).toEqual(["gudang-jakarta", { enabled: false }]);
        expect(screen.queryByText("Akses Ditolak")).toBeNull();
    });

    it("shows Akses Ditolak and hides the data for a user without the key", () => {
        access = "denied";
        render(<WarehouseDetailPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Gudang Jakarta")).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
        expect(useDetailMock.mock.calls[0]).toEqual(["gudang-jakarta", { enabled: false }]);
    });

    it("shows Akses Ditolak when the API answers 403, with no retry", () => {
        detailState = failed(new ApiClientError(403, "Forbidden"));
        render(<WarehouseDetailPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows the same Akses Ditolak view for a 401", () => {
        detailState = failed(new ApiClientError(401, "Unauthorized"));
        render(<WarehouseDetailPage />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
    });
});

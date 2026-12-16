/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";

const invalidate = vi.fn();

vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return {
        ...actual,
        useRouter: () => ({ invalidate }),
        Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
    };
});

import { WarehouseDetailRouteError, WarehouseListRouteError } from "@/features/warehouse/components/route-error";

afterEach(() => vi.clearAllMocks());

describe("WarehouseListRouteError", () => {
    it("shows Akses Ditolak for a 403 with no retry", () => {
        render(<WarehouseListRouteError error={new ApiClientError(403, "Forbidden")} />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows Akses Ditolak for a 401 with no retry", () => {
        render(<WarehouseListRouteError error={new ApiClientError(401, "Unauthorized")} />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Gudang Gagal Dimuat")).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows a fixed failure text with Coba Lagi and never the error message (AC20)", () => {
        const reset = vi.fn();
        render(<WarehouseListRouteError error={new ApiClientError(503, "ERP internal 10.0.0.5")} reset={reset} />);
        expect(screen.getByText("Gudang Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText(/10\.0\.0\.5/)).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(invalidate).toHaveBeenCalledTimes(1);
        expect(reset).toHaveBeenCalledTimes(1);
    });
});

describe("WarehouseDetailRouteError", () => {
    it("shows Akses Ditolak for a 403 with no retry", () => {
        render(<WarehouseDetailRouteError error={new ApiClientError(403, "Forbidden")} />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows Akses Ditolak for a 401 with no retry", () => {
        render(<WarehouseDetailRouteError error={new ApiClientError(401, "Unauthorized")} />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Gudang Gagal Dimuat")).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows Gudang Tidak Ditemukan with Kembali ke Daftar for a 404 and no data (AC17)", () => {
        render(<WarehouseDetailRouteError error={new ApiClientError(404, "Gudang tidak ditemukan")} />);
        expect(screen.getByText("Gudang Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" }).getAttribute("href")).toBe("/warehouse");
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows Gudang Tidak Ditemukan, with no Coba Lagi, for a 422 of an invalid slug (N1)", () => {
        render(<WarehouseDetailRouteError error={new ApiClientError(422, "Validation failed")} />);
        expect(screen.getByText("Gudang Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" }).getAttribute("href")).toBe("/warehouse");
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
        expect(screen.queryByText("Validation failed")).toBeNull();
    });

    it("shows Gudang Gagal Dimuat with Coba Lagi that repeats the read, and a way back (AC22)", () => {
        render(<WarehouseDetailRouteError error={new ApiClientError(503, "ERP tidak tersedia")} />);
        expect(screen.getByText("Gudang Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText("ERP tidak tersedia")).toBeNull();
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(invalidate).toHaveBeenCalledTimes(1);
    });
});

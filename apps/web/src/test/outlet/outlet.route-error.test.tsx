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

import { OutletDetailRouteError, OutletListRouteError } from "@/features/outlet/components/route-error";

afterEach(() => vi.clearAllMocks());

describe("OutletListRouteError", () => {
    it("shows Akses Ditolak for a 403 with no retry", () => {
        render(<OutletListRouteError error={new ApiClientError(403, "Forbidden")} />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows Akses Ditolak for a 401 with no retry (L179)", () => {
        render(<OutletListRouteError error={new ApiClientError(401, "Unauthorized")} />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Outlet Gagal Dimuat")).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows a fixed failure text with Coba Lagi and never the error message (AC21)", () => {
        const reset = vi.fn();
        render(<OutletListRouteError error={new ApiClientError(503, "ERP internal 10.0.0.5")} reset={reset} />);
        expect(screen.getByText("Outlet Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText(/10\.0\.0\.5/)).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(invalidate).toHaveBeenCalledTimes(1);
        expect(reset).toHaveBeenCalledTimes(1);
    });
});

describe("OutletDetailRouteError", () => {
    it("shows Akses Ditolak for a 403 with no retry", () => {
        render(<OutletDetailRouteError error={new ApiClientError(403, "Forbidden")} />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows Akses Ditolak for a 401 with no retry (L179)", () => {
        render(<OutletDetailRouteError error={new ApiClientError(401, "Unauthorized")} />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Outlet Gagal Dimuat")).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows Outlet Tidak Ditemukan with Kembali ke Daftar for a 404 and no retry (AC22)", () => {
        render(<OutletDetailRouteError error={new ApiClientError(404, "Outlet tidak ditemukan")} />);
        expect(screen.getByText("Outlet Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" }).getAttribute("href")).toBe("/outlet");
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows Outlet Tidak Ditemukan, with no Coba Lagi, for a 422 of an invalid code", () => {
        render(<OutletDetailRouteError error={new ApiClientError(422, "Validation failed")} />);
        expect(screen.getByText("Outlet Tidak Ditemukan")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" }).getAttribute("href")).toBe("/outlet");
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
        expect(screen.queryByText("Validation failed")).toBeNull();
    });

    it("shows Outlet Gagal Dimuat with Coba Lagi that repeats the read, and a way back (AC22)", () => {
        render(<OutletDetailRouteError error={new ApiClientError(503, "ERP tidak tersedia")} />);
        expect(screen.getByText("Outlet Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText("ERP tidak tersedia")).toBeNull();
        expect(screen.getByRole("link", { name: "Kembali ke Daftar" })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(invalidate).toHaveBeenCalledTimes(1);
    });
});

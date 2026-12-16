/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiClientError } from "@/lib/api";

const navigate = vi.fn();
const invalidate = vi.fn();
let routerSearch: unknown = {};

vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return {
        ...actual,
        useNavigate: () => navigate,
        useRouter: () => ({ invalidate, state: { location: { search: routerSearch } } }),
        Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
    };
});

import { FinishedGoodsRouteError } from "@/features/finished-goods/components/route-error";

afterEach(() => {
    navigate.mockReset();
    invalidate.mockReset();
    routerSearch = {};
});

describe("FinishedGoodsRouteError", () => {
    it("offers Halaman Pertama for an invalid URL, keeps every valid criterion, and drops the invalid ones", () => {
        const result = z.object({ status: z.enum(["ACTIVE"]) }).safeParse({ status: "DELETED" });
        if (result.success) throw new Error("expected failure");
        routerSearch = { search: "FG", status: "DELETED", gender: "MEN", page: 9, take: 50, cursor: "!!" };
        render(<FinishedGoodsRouteError error={new Error("Search param error", { cause: result.error })} reset={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: "Halaman Pertama" }));
        expect(navigate.mock.calls).toEqual([
            [{ to: "/finished-goods", search: { page: 1, take: 50, search: "FG", gender: "MEN" } }],
        ]);
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("drops an invalid search too and keeps nothing but page 1", () => {
        const result = z.object({ search: z.string().max(100) }).safeParse({ search: "x".repeat(101) });
        if (result.success) throw new Error("expected failure");
        routerSearch = { search: "x".repeat(101) };
        render(<FinishedGoodsRouteError error={new Error("Search param error", { cause: result.error })} reset={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: "Halaman Pertama" }));
        expect(navigate.mock.calls).toEqual([[{ to: "/finished-goods", search: { page: 1 } }]]);
    });

    it("recovers from a malformed URL take through Halaman Pertama, keeps the valid search, and shows no schema text", () => {
        const result = z.object({ take: z.number() }).safeParse({ take: "abc" });
        if (result.success) throw new Error("expected failure");
        routerSearch = { search: "FG", take: "abc" };
        const { container } = render(
            <FinishedGoodsRouteError error={new Error("Search param error", { cause: result.error })} reset={vi.fn()} />,
        );
        expect(container.textContent).not.toContain("invalid_type");
        expect(container.textContent).not.toContain("take");
        expect(screen.queryByRole("heading", { name: "Gagal Memuat Halaman" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Halaman Pertama" }));
        expect(navigate.mock.calls).toEqual([[{ to: "/finished-goods", search: { page: 1, search: "FG" } }]]);
    });

    it("shows a fixed Indonesian text for a 503 and never the backend message", () => {
        const secret = "connect ECONNREFUSED erp.internal:8443 key=abc123";
        const { container } = render(<FinishedGoodsRouteError error={new ApiClientError(503, secret)} reset={vi.fn()} />);
        expect(container.textContent).not.toContain("erp.internal");
        expect(container.textContent).not.toContain("abc123");
        expect(container.textContent).toContain("Katalog produk belum dapat dimuat. Coba lagi dalam beberapa saat.");
        expect(screen.getByRole("button", { name: "Coba Lagi" })).toBeTruthy();
    });

    it("shows a fixed text for an unknown error and never its message", () => {
        const { container } = render(<FinishedGoodsRouteError error={new Error("secret stack detail")} reset={vi.fn()} />);
        expect(container.textContent).not.toContain("secret stack detail");
        expect(container.textContent).toContain("Katalog produk belum dapat dimuat.");
    });

    it("shows Akses Ditolak for a 403 without a retry control", () => {
        render(<FinishedGoodsRouteError error={new ApiClientError(403, "Forbidden")} reset={vi.fn()} />);
        expect(screen.getByRole("heading", { name: "Akses Ditolak" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Halaman Pertama" })).toBeNull();
    });

    it("retries a catalog failure through the router and resets the boundary", () => {
        const reset = vi.fn();
        render(<FinishedGoodsRouteError error={new ApiClientError(503, "ERP tidak tersedia")} reset={reset} />);
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(invalidate).toHaveBeenCalledTimes(1);
        expect(reset).toHaveBeenCalledTimes(1);
    });

    it("treats an API 422, even one about a cursor, as a plain failure with Coba Lagi", () => {
        const error = new ApiClientError(422, "Validasi gagal", {
            code: "VALIDATION_ERROR",
            details: [{ path: "cursor", message: "Cursor tidak valid" }],
        });
        render(<FinishedGoodsRouteError error={error} reset={vi.fn()} />);
        expect(screen.queryByRole("button", { name: "Halaman Pertama" })).toBeNull();
        expect(screen.getByRole("button", { name: "Coba Lagi" })).toBeTruthy();
    });
});

/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";

const invalidate = vi.fn();

vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return { ...actual, useRouter: () => ({ invalidate }),
        Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
    };
});

import { FgGroupingRouteError } from "@/features/fg-grouping/components/route-error";

afterEach(() => vi.clearAllMocks());

describe("FgGroupingRouteError", () => {
    it.each([401, 403])("shows Akses Ditolak for a %i with no retry", (status) => {
        render(<FgGroupingRouteError error={new ApiClientError(status, "denied")} />);
        expect(screen.getByText("Akses Ditolak")).toBeTruthy();
        expect(screen.queryByText("Grup FG Gagal Dimuat")).toBeNull();
        expect(screen.queryByRole("button", { name: "Coba Lagi" })).toBeNull();
    });

    it("shows a fixed failure text with Coba Lagi and never the error message (AC17)", () => {
        const reset = vi.fn();
        render(<FgGroupingRouteError error={new ApiClientError(503, "ERP internal 10.0.0.5")} reset={reset} />);
        expect(screen.getByText("Grup FG Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText(/10\.0\.0\.5/)).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        expect(invalidate).toHaveBeenCalledTimes(1);
        expect(reset).toHaveBeenCalledTimes(1);
    });

    it("shows the same fixed text for an error that is not an API error", () => {
        render(<FgGroupingRouteError error={new Error("Cannot read properties of undefined")} />);
        expect(screen.getByText("Grup FG Gagal Dimuat")).toBeTruthy();
        expect(screen.queryByText(/Cannot read/)).toBeNull();
    });
});

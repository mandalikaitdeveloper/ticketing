// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SearchParamError } from "@tanstack/react-router";
import { z } from "zod";
import { ApiClientError } from "@/lib/api";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    Link: ({ to, children }: { to: string; children: string }) => <a href={to}>{children}</a>,
}));

import { RouteError } from "@/components/route-error";

const RAW = '[ { "code": "too_small", "path": [ "page" ] } ]';

function zodError(): Error {
    try { z.object({ page: z.number().min(1) }).parse({ page: 0 }); } catch (error) { return error as Error; }
    return new Error("unreachable");
}

describe("RouteError", () => {
    it.each([
        ["a search param error", new SearchParamError(RAW)],
        // The router wraps a params.parse failure in a PathParamError (message = JSON, cause = the ZodError).
        ["a path param error", new Error(RAW, { cause: zodError() })],
        ["a Zod error", zodError()],
    ])("shows a short Indonesian text and no validation JSON for %s", (_name, error) => {
        render(<RouteError error={error} reset={vi.fn()} />);
        expect(screen.getByText("Alamat halaman tidak valid. Periksa tautan lalu coba lagi.")).toBeTruthy();
        expect(screen.queryByText(/too_small|"path"|page/)).toBeNull();
        expect(screen.getByRole("heading", { name: "Gagal Memuat Halaman" })).toBeTruthy();
    });

    it("keeps the cleaned message of another error", () => {
        render(<RouteError error={new Error("Koneksi terputus")} />);
        expect(screen.getByText("Koneksi terputus")).toBeTruthy();
    });

    it("shows Akses Ditolak for a 403", () => {
        render(<RouteError error={new ApiClientError(403, "x", { code: "FORBIDDEN", message: "x" })} />);
        expect(screen.getByRole("heading", { name: "Akses Ditolak" })).toBeTruthy();
    });
});

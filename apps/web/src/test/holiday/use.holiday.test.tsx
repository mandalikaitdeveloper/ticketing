/** @vitest-environment jsdom */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiClientError } from "@/lib/api";

const createMock = vi.fn();
const renameMock = vi.fn();
const removeMock = vi.fn();
const setAtomMock = vi.fn();
vi.mock("@/features/holiday/holiday.service", () => ({
    list: vi.fn(),
    create: (...args: unknown[]) => createMock(...args),
    rename: (...args: unknown[]) => renameMock(...args),
    remove: (...args: unknown[]) => removeMock(...args),
}));
vi.mock("jotai", async (importOriginal) => {
    const actual = await importOriginal<typeof import("jotai")>();
    return { ...actual, useSetAtom: () => setAtomMock };
});

import { useActionHoliday, useFormHoliday } from "@/features/holiday/use.holiday";

function setup() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    return { invalidate, wrapper };
}

const LIST_KEY = { queryKey: ["holiday"], type: "all" };

beforeEach(() => { createMock.mockReset(); renameMock.mockReset(); removeMock.mockReset(); setAtomMock.mockReset(); });

describe("useFormHoliday", () => {
    test("create calls the service, invalidates the list, and tells the count", async () => {
        createMock.mockResolvedValue({ items: [{ date: "2026-12-24", name: "A" }, { date: "2026-12-25", name: "A" }] });
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useFormHoliday(), { wrapper });
        await act(async () => { await result.current.create.mutateAsync({ start_date: "2026-12-24", end_date: "2026-12-25", name: "A" }); });
        expect(createMock).toHaveBeenCalledWith({ start_date: "2026-12-24", end_date: "2026-12-25", name: "A" });
        expect(invalidate).toHaveBeenCalledWith(LIST_KEY);
        expect(setAtomMock).toHaveBeenCalledWith(expect.objectContaining({ message: "2 hari libur ditambahkan" }));
    });

    test("a 409 keeps details.dates on the ApiClientError", async () => {
        const body = { code: "HOLIDAY_DATE_TAKEN", message: "Tanggal sudah ada", details: { dates: ["2026-12-25"] } };
        createMock.mockRejectedValue(new ApiClientError(409, body.message, body));
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useFormHoliday(), { wrapper });
        let error: unknown;
        await act(async () => { error = await result.current.create.mutateAsync({ start_date: "2026-12-25", name: "A" }).catch((e: unknown) => e); });
        expect(error).toBeInstanceOf(ApiClientError);
        expect((error as ApiClientError).body).toEqual(body);
        expect(invalidate).not.toHaveBeenCalled();
    });

    test("rename calls the service with the date and the name, and invalidates the list", async () => {
        renameMock.mockResolvedValue({ date: "2026-12-25", name: "B" });
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useFormHoliday(), { wrapper });
        await act(async () => { await result.current.rename.mutateAsync({ date: "2026-12-25", body: { name: "B" } }); });
        expect(renameMock).toHaveBeenCalledWith("2026-12-25", { name: "B" });
        expect(invalidate).toHaveBeenCalledWith(LIST_KEY);
        expect(setAtomMock).toHaveBeenCalledWith(expect.objectContaining({ message: "Nama hari libur disimpan" }));
    });

    test("a 404 on rename reloads the list", async () => {
        renameMock.mockRejectedValue(new ApiClientError(404, "x", { code: "HOLIDAY_NOT_FOUND" }));
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useFormHoliday(), { wrapper });
        await act(async () => { await result.current.rename.mutateAsync({ date: "2026-12-25", body: { name: "B" } }).catch(() => undefined); });
        expect(invalidate).toHaveBeenCalledWith(LIST_KEY);
        expect(setAtomMock).toHaveBeenCalledWith({ message: "Hari libur tidak ditemukan. Daftar dimuat ulang." });
    });
});

describe("useActionHoliday", () => {
    test("remove calls the service with the date and invalidates the list", async () => {
        removeMock.mockResolvedValue({ date: "2026-12-25" });
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useActionHoliday(), { wrapper });
        await act(async () => { await result.current.remove.mutateAsync("2026-12-25"); });
        expect(removeMock).toHaveBeenCalledWith("2026-12-25");
        expect(invalidate).toHaveBeenCalledWith(LIST_KEY);
        expect(setAtomMock).toHaveBeenCalledWith(expect.objectContaining({ message: "Hari libur dihapus" }));
    });

    test("a 404 on remove shows the toast and reloads the list", async () => {
        removeMock.mockRejectedValue(new ApiClientError(404, "x", { code: "HOLIDAY_NOT_FOUND" }));
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useActionHoliday(), { wrapper });
        await act(async () => { await result.current.remove.mutateAsync("2026-12-25").catch(() => undefined); });
        expect(invalidate).toHaveBeenCalledWith(LIST_KEY);
        expect(setAtomMock).toHaveBeenCalledWith({ message: "Hari libur tidak ditemukan. Daftar dimuat ulang." });
    });

    test("another remove error shows a fixed message with the next step, never the API text (DS-W03)", async () => {
        removeMock.mockRejectedValue(new ApiClientError(500, "INTERNAL_SERVER_ERROR: prisma P2003", { code: "INTERNAL_SERVER_ERROR" }));
        const { wrapper } = setup();
        const { result } = renderHook(() => useActionHoliday(), { wrapper });
        await act(async () => { await result.current.remove.mutateAsync("2026-12-25").catch(() => undefined); });
        expect(setAtomMock).toHaveBeenCalledWith({ message: "Hari libur tidak dapat dihapus. Coba lagi." });
    });
});

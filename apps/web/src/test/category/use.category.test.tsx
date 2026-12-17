/** @vitest-environment jsdom */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiClientError } from "@/lib/api";

const createMock = vi.fn();
const updateMock = vi.fn();
const deactivateMock = vi.fn();
const activateMock = vi.fn();
const setAtomMock = vi.fn();
vi.mock("@/features/category/category.service", () => ({
    list: vi.fn(),
    create: (...args: unknown[]) => createMock(...args),
    update: (...args: unknown[]) => updateMock(...args),
    deactivate: (...args: unknown[]) => deactivateMock(...args),
    activate: (...args: unknown[]) => activateMock(...args),
}));
vi.mock("jotai", async (importOriginal) => {
    const actual = await importOriginal<typeof import("jotai")>();
    return { ...actual, useSetAtom: () => setAtomMock };
});

import { useActionCategory, useFormCategory } from "@/features/category/use.category";
import { ticketQueries } from "@/features/ticket/ticket.queries";

const ID = "3f0c1c5e-7b0e-4b6e-9a53-1d2f6c1d9a10";
const ITEM = { id: ID, name: "Jaringan", sort_order: 1, is_active: true };
const SETTINGS_KEY = { queryKey: ["category"], type: "all" };
const OPTIONS_KEY = { queryKey: ["ticket", "categories"], type: "all" };

function setup() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    return { invalidate, wrapper };
}

const apiError = (status: number, code: string) => new ApiClientError(status, "x", { code, message: "x" });

beforeEach(() => {
    for (const mock of [createMock, updateMock, deactivateMock, activateMock, setAtomMock]) mock.mockReset();
});

describe("useFormCategory", () => {
    test("create invalidates the settings key and the S2 options key and names the category", async () => {
        createMock.mockResolvedValue(ITEM);
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useFormCategory(), { wrapper });
        await act(async () => { await result.current.create.mutateAsync({ name: "Jaringan" }); });
        expect(createMock).toHaveBeenCalledWith({ name: "Jaringan" });
        expect(invalidate).toHaveBeenCalledWith(SETTINGS_KEY);
        expect(invalidate).toHaveBeenCalledWith(OPTIONS_KEY);
        expect(setAtomMock).toHaveBeenCalledWith(expect.objectContaining({ message: "Kategori Jaringan ditambahkan" }));
    });

    test("create marks the cached ticket form options stale (the key comes from ticketQueries)", async () => {
        createMock.mockResolvedValue(ITEM);
        const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
        const optionsKey = ticketQueries.categories().queryKey;
        qc.setQueryData(optionsKey, { items: [] });
        qc.setQueryData(["unrelated"], 1);
        const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
        const { result } = renderHook(() => useFormCategory(), { wrapper });
        await act(async () => { await result.current.create.mutateAsync({ name: "Jaringan" }); });
        expect(qc.getQueryState(optionsKey)?.isInvalidated).toBe(true);
        expect(qc.getQueryState(["unrelated"])?.isInvalidated).toBe(false);
    });

    test("a 409 on the name reaches the caller as ApiClientError with its code", async () => {
        createMock.mockRejectedValue(apiError(409, "CATEGORY_NAME_TAKEN"));
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useFormCategory(), { wrapper });
        let error: unknown;
        await act(async () => { error = await result.current.create.mutateAsync({ name: "Jaringan" }).catch((e: unknown) => e); });
        expect(error).toBeInstanceOf(ApiClientError);
        expect((error as ApiClientError).body).toMatchObject({ code: "CATEGORY_NAME_TAKEN" });
        expect(invalidate).not.toHaveBeenCalled();
    });

    test("a 409 for the limit shows the toast and reloads so the add button hides", async () => {
        createMock.mockRejectedValue(apiError(409, "CATEGORY_LIMIT_REACHED"));
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useFormCategory(), { wrapper });
        await act(async () => { await result.current.create.mutateAsync({ name: "Baru" }).catch(() => undefined); });
        expect(setAtomMock).toHaveBeenCalledWith({ message: "Batas 100 kategori tercapai." });
        expect(invalidate).toHaveBeenCalledWith(SETTINGS_KEY);
    });

    test("update calls the service with the id and invalidates both keys", async () => {
        updateMock.mockResolvedValue(ITEM);
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useFormCategory(), { wrapper });
        await act(async () => { await result.current.update.mutateAsync({ id: ID, body: { sort_order: 2 } }); });
        expect(updateMock).toHaveBeenCalledWith(ID, { sort_order: 2 });
        expect(invalidate).toHaveBeenCalledWith(SETTINGS_KEY);
        expect(invalidate).toHaveBeenCalledWith(OPTIONS_KEY);
        expect(setAtomMock).toHaveBeenCalledWith(expect.objectContaining({ message: "Perubahan disimpan" }));
    });

    test("notifyUnchanged tells the user without a request or a reload", () => {
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useFormCategory(), { wrapper });
        act(() => result.current.notifyUnchanged());
        expect(setAtomMock).toHaveBeenCalledWith(expect.objectContaining({ message: "Perubahan disimpan" }));
        expect(updateMock).not.toHaveBeenCalled();
        expect(invalidate).not.toHaveBeenCalled();
    });

    test("a 404 on update shows the toast and reloads", async () => {
        updateMock.mockRejectedValue(apiError(404, "CATEGORY_NOT_FOUND"));
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useFormCategory(), { wrapper });
        await act(async () => { await result.current.update.mutateAsync({ id: ID, body: { name: "X" } }).catch(() => undefined); });
        expect(setAtomMock).toHaveBeenCalledWith({ message: "Kategori tidak ditemukan. Daftar dimuat ulang." });
        expect(invalidate).toHaveBeenCalledWith(SETTINGS_KEY);
    });
});

describe("useActionCategory", () => {
    test("deactivate invalidates both keys and names the category", async () => {
        deactivateMock.mockResolvedValue({ ...ITEM, is_active: false });
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useActionCategory(), { wrapper });
        await act(async () => { await result.current.deactivate.mutateAsync(ID); });
        expect(deactivateMock).toHaveBeenCalledWith(ID);
        expect(invalidate).toHaveBeenCalledWith(SETTINGS_KEY);
        expect(invalidate).toHaveBeenCalledWith(OPTIONS_KEY);
        expect(setAtomMock).toHaveBeenCalledWith(expect.objectContaining({ message: "Kategori Jaringan dinonaktifkan" }));
    });

    test("activate invalidates both keys and names the category", async () => {
        activateMock.mockResolvedValue(ITEM);
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useActionCategory(), { wrapper });
        await act(async () => { await result.current.activate.mutateAsync(ID); });
        expect(activateMock).toHaveBeenCalledWith(ID);
        expect(invalidate).toHaveBeenCalledWith(OPTIONS_KEY);
        expect(setAtomMock).toHaveBeenCalledWith(expect.objectContaining({ message: "Kategori Jaringan diaktifkan" }));
    });

    test("a 409 on the last active category shows the toast", async () => {
        deactivateMock.mockRejectedValue(apiError(409, "CATEGORY_LAST_ACTIVE"));
        const { wrapper } = setup();
        const { result } = renderHook(() => useActionCategory(), { wrapper });
        await act(async () => { await result.current.deactivate.mutateAsync(ID).catch(() => undefined); });
        expect(setAtomMock).toHaveBeenCalledWith({ message: "Minimal satu kategori harus aktif." });
    });

    test("any other failure of a row button shows its message as a toast", async () => {
        deactivateMock.mockRejectedValue(new ApiClientError(500, "Server error", { code: "INTERNAL" }));
        const { wrapper } = setup();
        const { result } = renderHook(() => useActionCategory(), { wrapper });
        await act(async () => { await result.current.deactivate.mutateAsync(ID).catch(() => undefined); });
        expect(setAtomMock).toHaveBeenCalledWith({ message: "Server error" });
    });

    test("a 404 shows the not found toast and reloads", async () => {
        activateMock.mockRejectedValue(apiError(404, "CATEGORY_NOT_FOUND"));
        const { invalidate, wrapper } = setup();
        const { result } = renderHook(() => useActionCategory(), { wrapper });
        await act(async () => { await result.current.activate.mutateAsync(ID).catch(() => undefined); });
        expect(setAtomMock).toHaveBeenCalledWith({ message: "Kategori tidak ditemukan. Daftar dimuat ulang." });
        expect(invalidate).toHaveBeenCalledWith(SETTINGS_KEY);
    });
});

/** @vitest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStore, Provider } from "jotai";
import { ApiClientError } from "@/lib/api";
import { errorAtom } from "@/shared/store";
import { DepartmentRenameDialog } from "@/features/department/components/rename-dialog";

const mutation = vi.hoisted(() => ({ mutateAsync: vi.fn(), isPending: false }));
vi.mock("@/features/department/use.department", () => ({ useFormDepartment: () => mutation }));
afterEach(() => {
    mutation.isPending = false;
    vi.resetAllMocks();
});

function setup() {
    const close = vi.fn();
    const store = createStore();
    render(<Provider store={store}>
        <DepartmentRenameDialog department={{ id: "d1", slug: "gudang", display_name: "Gudang", created_at: new Date(0) }}
            onClose={close} />
    </Provider>);
    return { close, store };
}

describe("Ubah Nama Departemen", () => {
    it("puts focus on the Nama Departemen field when it opens (department ui.md)", async () => {
        setup();
        // No element lookup here: read the focused element itself, so the test cannot focus anything by its own query.
        await waitFor(() => {
            const focused = document.activeElement as HTMLInputElement | null;
            expect(focused?.tagName).toBe("INPUT");
            expect(focused?.value).toBe("Gudang");
        });
    });

    it("closes after sending just the trimmed name", async () => {
        const { close } = setup();
        const field = screen.getByRole("textbox", { name: /Nama departemen/ });
        expect(field).toHaveProperty("value", "Gudang");
        fireEvent.change(field, { target: { value: " Gudang Barat " } });
        fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
        await waitFor(() => expect(close).toHaveBeenCalledOnce());
        expect(mutation.mutateAsync).toHaveBeenCalledExactlyOnceWith({ display_name: "Gudang Barat" });
    });

    it("shows the required hint locally and keeps the dialog open", async () => {
        const { close } = setup();
        fireEvent.change(screen.getByRole("textbox", { name: /Nama departemen/ }), { target: { value: " " } });
        fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
        expect(await screen.findByText("Nama Departemen wajib diisi.")).toBeTruthy();
        expect(mutation.mutateAsync).not.toHaveBeenCalled();
        expect(close).not.toHaveBeenCalled();
    });

    it("maps validation details to the field", async () => {
        mutation.mutateAsync.mockRejectedValueOnce(new ApiClientError(422, "Invalid", {
            details: [{ path: ["display_name"], message: "Nama Departemen wajib diisi." }],
        }));
        const { close } = setup();
        fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
        expect(await screen.findByText("Nama Departemen wajib diisi.")).toBeTruthy();
        expect(close).not.toHaveBeenCalled();
    });

    it("shows a recovery message when the department disappears", async () => {
        mutation.mutateAsync.mockRejectedValueOnce(new ApiClientError(404, "Missing"));
        const { store } = setup();
        fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
        await waitFor(() => expect(store.get(errorAtom)).toMatchObject({
            message: "Departemen tidak ditemukan. Muat ulang daftar.",
        }));
    });

    it("keeps the dialog open and blocks duplicate saves while pending", () => {
        mutation.isPending = true;
        const { close } = setup();
        expect(screen.getByRole("button", { name: "Menyimpan..." })).toHaveProperty("disabled", true);
        expect(screen.getByRole("button", { name: "Batal" })).toHaveProperty("disabled", true);
        expect(close).not.toHaveBeenCalled();
    });

    it("closes without writing on Batal", () => {
        const { close } = setup();
        fireEvent.click(screen.getByRole("button", { name: "Batal" }));
        expect(close).toHaveBeenCalledOnce();
        expect(mutation.mutateAsync).not.toHaveBeenCalled();
    });
});

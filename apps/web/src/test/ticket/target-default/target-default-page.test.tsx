/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, expect, it, vi } from "vitest";
import { currentUserAtom } from "@/features/auth/auth.store";
import { TargetDefaultPage } from "@/features/ticket/target-default/components";
import * as service from "@/features/ticket/target-default/target-default.service";
import { ApiClientError } from "@/lib/api";
import { PERMISSIONS } from "@/shared/permissions";
import { notificationAtom } from "@/shared/store";
import { makeSession } from "@/test/auth/session.fixture";

vi.mock("@/features/ticket/target-default/target-default.service", () => ({ read: vi.fn(), save: vi.fn() }));
afterEach(() => vi.resetAllMocks());

const initial = { high_hours: 8, medium_hours: 24, low_hours: 48 };

async function setup(permissions: string[]) {
    vi.mocked(service.read).mockResolvedValue(initial);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    render(<Provider store={store}><QueryClientProvider client={client}><TargetDefaultPage /></QueryClientProvider></Provider>);
    const high = await screen.findByRole("spinbutton", { name: /Tinggi/ });
    return { store, high };
}

const manage = [PERMISSIONS.ticketing.targetDefaultManage];

it.each([
    ["0", "Jam prioritas tinggi minimal 1 jam"],
    ["1.5", "Jam prioritas tinggi harus bilangan bulat"],
])("refuses %s hours with the form schema message and does not save", async (value, message) => {
    const { high } = await setup(manage);
    fireEvent.change(high, { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(service.save).not.toHaveBeenCalled();
});

it("notifies the person after a successful save", async () => {
    const { store, high } = await setup(manage);
    vi.mocked(service.save).mockResolvedValue({ ...initial, high_hours: 12 });
    fireEvent.change(high, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(store.get(notificationAtom)).toMatchObject({ message: "Target bawaan disimpan" }));
});

it("renders the values without Simpan and Batal when the person cannot manage", async () => {
    const { high } = await setup([PERMISSIONS.ticketing.targetDefaultRead]);
    expect(high).toHaveProperty("value", "8");
    expect(screen.queryByRole("button", { name: "Simpan" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Batal" })).toBeNull();
});

it("maps a 422 detail with a field path onto that field", async () => {
    const { high } = await setup(manage);
    vi.mocked(service.save).mockRejectedValue(new ApiClientError(422, "Unprocessable", {
        details: [{ path: ["high_hours"], message: "Tinggi tidak boleh lebih kecil dari Sedang" }],
    }));
    fireEvent.change(high, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Tinggi tidak boleh lebih kecil dari Sedang")).toBeTruthy();
    expect(screen.queryByText("Target bawaan tidak dapat disimpan. Coba lagi.")).toBeNull();
});

it("shows the root alert when the save fails without field details", async () => {
    const { high } = await setup(manage);
    vi.mocked(service.save).mockRejectedValue(new ApiClientError(500, "Server error"));
    fireEvent.change(high, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Target bawaan tidak dapat disimpan. Coba lagi.");
});

it("resets unsaved edits and submits only valid replacement hours", async () => {
    vi.mocked(service.read).mockResolvedValue(initial);
    vi.mocked(service.save).mockResolvedValue({ ...initial, high_hours: 12 });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions: [PERMISSIONS.ticketing.targetDefaultManage] }));
    render(<Provider store={store}><QueryClientProvider client={client}><TargetDefaultPage /></QueryClientProvider></Provider>);

    const high = await screen.findByRole("spinbutton", { name: /Tinggi/ });
    const save = screen.getByRole("button", { name: "Simpan" });
    expect(high).toHaveProperty("value", "8");
    fireEvent.change(high, { target: { value: "721" } });
    fireEvent.click(save);
    expect(await screen.findByText(/maksimal 720 jam/)).toBeTruthy();
    expect(service.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    expect(high).toHaveProperty("value", "8");
    fireEvent.change(high, { target: { value: "12" } });
    fireEvent.click(save);
    await waitFor(() => expect(service.save).toHaveBeenCalledExactlyOnceWith({ ...initial, high_hours: 12 }));
    await waitFor(() => expect(save).toHaveProperty("disabled", true));
});

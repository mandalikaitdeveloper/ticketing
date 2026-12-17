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

it("keeps the fields read-only when the person cannot manage (DS-O03)", async () => {
    const { high } = await setup([PERMISSIONS.ticketing.targetDefaultRead]);
    expect(high).toHaveProperty("readOnly", true);
});

it("keeps the action footer sticky at the bottom of the scroll area (DS-F06)", async () => {
    await setup(manage);
    const footer = screen.getByRole("button", { name: "Simpan" }).parentElement as HTMLElement;
    const tokens = footer.className.split(/\s+/);
    for (const token of ["sticky", "-bottom-4", "md:-bottom-6", "bg-card"]) expect(tokens).toContain(token);
    expect(tokens).not.toContain("bottom-0");
});

it("keeps the fields editable when the person can manage", async () => {
    const { high } = await setup(manage);
    expect(high).toHaveProperty("readOnly", false);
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

// BR24, AC72 to AC76 (docs/modules/ticket/assignment/README.md): the order message shows under the field that is too big.
const HIGH_OVER_MEDIUM = "Jam prioritas tinggi tidak boleh lebih besar dari prioritas sedang";
const MEDIUM_OVER_LOW = "Jam prioritas sedang tidak boleh lebih besar dari prioritas rendah";

const field = (name: RegExp) => screen.getByRole("spinbutton", { name });
/** The message sits in the wrapper of its own field and in no other wrapper. */
function expectUnder(message: string, own: HTMLElement, others: HTMLElement[]) {
    const wrapper = screen.getByText(message).closest("div.w-full");
    expect(wrapper?.contains(own)).toBe(true);
    for (const other of others) expect(wrapper?.contains(other)).toBe(false);
}
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });

it("AC72: shows the order message under Tinggi and under Sedang, and saves nothing", async () => {
    await setup(manage);
    type(field(/Tinggi/), "100"); type(field(/Sedang/), "48"); type(field(/Rendah/), "24");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText(HIGH_OVER_MEDIUM)).toBeTruthy();
    expectUnder(HIGH_OVER_MEDIUM, field(/Tinggi/), [field(/Sedang/), field(/Rendah/)]);
    expectUnder(MEDIUM_OVER_LOW, field(/Sedang/), [field(/Tinggi/), field(/Rendah/)]);
    expect(service.save).not.toHaveBeenCalled();
});

it("AC73: high over medium shows one message, under Tinggi", async () => {
    await setup(manage);
    type(field(/Tinggi/), "30"); type(field(/Sedang/), "24"); type(field(/Rendah/), "48");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText(HIGH_OVER_MEDIUM)).toBeTruthy();
    expectUnder(HIGH_OVER_MEDIUM, field(/Tinggi/), [field(/Sedang/)]);
    expect(screen.queryByText(MEDIUM_OVER_LOW)).toBeNull();
});

it("AC73: medium over low shows one message, under Sedang", async () => {
    await setup(manage);
    type(field(/Sedang/), "60");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText(MEDIUM_OVER_LOW)).toBeTruthy();
    expectUnder(MEDIUM_OVER_LOW, field(/Sedang/), [field(/Tinggi/), field(/Rendah/)]);
    expect(screen.queryByText(HIGH_OVER_MEDIUM)).toBeNull();
});

it("AC74: equal values save", async () => {
    await setup(manage);
    vi.mocked(service.save).mockResolvedValue({ high_hours: 24, medium_hours: 24, low_hours: 24 });
    type(field(/Tinggi/), "24"); type(field(/Rendah/), "24");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(service.save).toHaveBeenCalledExactlyOnceWith({ high_hours: 24, medium_hours: 24, low_hours: 24 }));
    expect(screen.queryByText(HIGH_OVER_MEDIUM)).toBeNull();
    expect(screen.queryByText(MEDIUM_OVER_LOW)).toBeNull();
});

it("shows the two details of a server 422 under their own fields", async () => {
    await setup(manage);
    vi.mocked(service.save).mockRejectedValue(new ApiClientError(422, "Unprocessable", {
        details: [
            { path: ["high_hours"], message: HIGH_OVER_MEDIUM },
            { path: ["medium_hours"], message: MEDIUM_OVER_LOW },
        ],
    }));
    type(field(/Tinggi/), "12");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText(HIGH_OVER_MEDIUM)).toBeTruthy();
    expectUnder(HIGH_OVER_MEDIUM, field(/Tinggi/), [field(/Sedang/), field(/Rendah/)]);
    expectUnder(MEDIUM_OVER_LOW, field(/Sedang/), [field(/Tinggi/), field(/Rendah/)]);
    expect(screen.queryByText("Target bawaan tidak dapat disimpan. Coba lagi.")).toBeNull();
});

it("clears the message under a field once the other field that caused it is corrected", async () => {
    await setup(manage);
    // 8, 60, 48: medium is over low. The fix may be on Rendah: the message under Sedang must go.
    type(field(/Sedang/), "60");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText(MEDIUM_OVER_LOW)).toBeTruthy();
    type(field(/Rendah/), "72");
    await waitFor(() => expect(screen.queryByText(MEDIUM_OVER_LOW)).toBeNull());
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

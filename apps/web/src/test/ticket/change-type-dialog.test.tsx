/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChangeTypeDialog } from "@/features/ticket/components/assignment/change-type-dialog";
import * as service from "@/features/ticket/ticket.service";
import { ApiClientError } from "@/lib/api";
import { errorAtom } from "@/shared/store";
import { category, makeTicket, stubFormObservers } from "./ticket.fixture";

vi.mock("@/features/ticket/ticket.service", () => ({ changeType: vi.fn(), categories: vi.fn() }));

const otherCategory = { id: "fb8f53d5-9069-4ee1-8f83-6771d185629a", name: "Perangkat" };

beforeEach(() => {
    stubFormObservers();
    vi.mocked(service.categories).mockResolvedValue({ items: [category, otherCategory] });
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

function setup(overrides: Parameters<typeof makeTicket>[0] = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    const onClose = vi.fn();
    const onMissing = vi.fn();
    render(<Provider store={store}><QueryClientProvider client={client}>
        <ChangeTypeDialog ticket={makeTicket({ version: 4, ...overrides })} onClose={onClose} onMissing={onMissing} />
    </QueryClientProvider></Provider>);
    return { store, onClose, onMissing };
}

async function readySubmit() {
    const submit = screen.getByRole("button", { name: "Simpan" });
    await waitFor(() => expect(submit).toHaveProperty("disabled", false));
    return submit;
}

async function chooseOther() {
    const box = await screen.findByRole("combobox", { name: /Kategori/ });
    await waitFor(() => expect(box).toHaveProperty("disabled", false));
    fireEvent.click(box);
    fireEvent.click(await screen.findByRole("option", { name: "Perangkat" }));
}

describe("change type dialog", () => {
    it("sends the new type, the new category and the ticket version", async () => {
        vi.mocked(service.changeType).mockResolvedValueOnce(makeTicket({ version: 5 }));
        const { onClose } = setup();
        fireEvent.click(screen.getByRole("radio", { name: /Permintaan Perubahan/ }));
        await chooseOther();
        fireEvent.click(await readySubmit());
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.changeType).toHaveBeenCalledExactlyOnceWith(1087, {
            type: "service", category_id: otherCategory.id, version: 4,
        });
    });

    it("sends unchanged values as they are", async () => {
        vi.mocked(service.changeType).mockResolvedValueOnce(makeTicket({ version: 5 }));
        const { onClose } = setup();
        fireEvent.click(await readySubmit());
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.changeType).toHaveBeenCalledExactlyOnceWith(1087, {
            type: "incident", category_id: category.id, version: 4,
        });
    });

    it("keeps an inactive current category selectable and sends its id", async () => {
        vi.mocked(service.categories).mockResolvedValue({ items: [otherCategory] });
        vi.mocked(service.changeType).mockResolvedValueOnce(makeTicket({ version: 5 }));
        const { onClose } = setup({ category: { ...category, is_active: false } });
        expect(await screen.findByText("Jaringan (nonaktif)")).toBeTruthy();
        fireEvent.click(await readySubmit());
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.changeType).toHaveBeenCalledExactlyOnceWith(1087, {
            type: "incident", category_id: category.id, version: 4,
        });
    });

    it("maps a 422 with field details to the category field and keeps the dialog open", async () => {
        vi.mocked(service.changeType).mockRejectedValueOnce(new ApiClientError(422, "Invalid", {
            details: [{ path: ["category_id"], message: "Kategori tidak aktif" }],
        }));
        const { onClose } = setup();
        fireEvent.click(await readySubmit());
        expect(await screen.findByText("Kategori tidak aktif")).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("closes the dialog and shows the stale toast text on a 409", async () => {
        vi.mocked(service.changeType).mockRejectedValueOnce(new ApiClientError(409, "Stale"));
        const { onClose, store } = setup();
        fireEvent.click(await readySubmit());
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(store.get(errorAtom)).toMatchObject({ message: "Tiket sudah berubah. Data dimuat ulang." });
    });

    it("closes the dialog and calls onMissing on a 404", async () => {
        vi.mocked(service.changeType).mockRejectedValueOnce(new ApiClientError(404, "Gone"));
        const { onClose, onMissing } = setup();
        fireEvent.click(await readySubmit());
        await waitFor(() => expect(onMissing).toHaveBeenCalledOnce());
        expect(onClose).toHaveBeenCalledOnce();
    });

    it("shows the busy text and sends once for two clicks", async () => {
        let finish: (ticket: ReturnType<typeof makeTicket>) => void = () => {};
        vi.mocked(service.changeType).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
        const { onClose } = setup();
        const submit = await readySubmit();
        fireEvent.click(submit);
        fireEvent.click(submit);
        expect(await screen.findByRole("button", { name: "Menyimpan..." })).toHaveProperty("disabled", true);
        finish(makeTicket({ version: 5 }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.changeType).toHaveBeenCalledOnce();
    });
});

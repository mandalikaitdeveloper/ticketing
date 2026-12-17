/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RejectDialog } from "@/features/ticket/components/assignment/reject-dialog";
import * as service from "@/features/ticket/ticket.service";
import { ApiClientError } from "@/lib/api";
import { errorAtom } from "@/shared/store";
import { makeTicket, stubFormObservers } from "./ticket.fixture";

vi.mock("@/features/ticket/ticket.service", () => ({ reject: vi.fn() }));

beforeEach(() => { stubFormObservers(); });
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    const onClose = vi.fn();
    const onMissing = vi.fn();
    const ticket = makeTicket({ version: 5 });
    render(<Provider store={store}><QueryClientProvider client={client}>
        <RejectDialog ticket={ticket} onClose={onClose} onMissing={onMissing} />
    </QueryClientProvider></Provider>);
    return { store, onClose, onMissing };
}

const reasonBox = () => screen.getByRole("textbox", { name: /Alasan/ });
const submitButton = () => screen.getByRole("button", { name: "Tolak Tiket" });
const type = (value: string) => fireEvent.change(reasonBox(), { target: { value } });

describe("reject dialog", () => {
    it("sends the reason with inner spaces and newlines and the ticket version", async () => {
        vi.mocked(service.reject).mockResolvedValueOnce(makeTicket({ version: 6, status: "rejected" }));
        const { onClose } = setup();
        type("Bukan  ranah IT.\nCoba hubungi vendor.");
        fireEvent.click(submitButton());
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.reject).toHaveBeenCalledExactlyOnceWith(1087, {
            reason: "Bukan  ranah IT.\nCoba hubungi vendor.", version: 5,
        });
    });

    it("shows the field message and sends nothing for an empty reason", async () => {
        const { onClose } = setup();
        type("   ");
        fireEvent.click(submitButton());
        expect(await screen.findByText("Alasan penolakan wajib diisi")).toBeTruthy();
        expect(service.reject).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("shows the field message and sends nothing for a reason over 1000 characters", async () => {
        setup();
        type("a".repeat(1001));
        fireEvent.click(submitButton());
        expect(await screen.findByText("Alasan penolakan maksimal 1000 karakter")).toBeTruthy();
        expect(service.reject).not.toHaveBeenCalled();
    });

    it("maps a 422 with field details to the reason field and keeps the dialog open", async () => {
        vi.mocked(service.reject).mockRejectedValueOnce(new ApiClientError(422, "Invalid", {
            details: [{ path: ["reason"], message: "Alasan ditolak server" }],
        }));
        const { onClose } = setup();
        type("Alasan");
        fireEvent.click(submitButton());
        expect(await screen.findByText("Alasan ditolak server")).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("shows a generic alert for an error without field details", async () => {
        vi.mocked(service.reject).mockRejectedValueOnce(new ApiClientError(500, "Boom"));
        const { onClose } = setup();
        type("Alasan");
        fireEvent.click(submitButton());
        expect((await screen.findByRole("alert")).textContent).toBe("Perubahan tidak dapat disimpan. Coba lagi.");
        expect(onClose).not.toHaveBeenCalled();
    });

    it("closes the dialog and shows the stale toast text on a 409", async () => {
        vi.mocked(service.reject).mockRejectedValueOnce(new ApiClientError(409, "Stale"));
        const { onClose, store } = setup();
        type("Alasan");
        fireEvent.click(submitButton());
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(store.get(errorAtom)).toMatchObject({ message: "Tiket sudah berubah. Data dimuat ulang." });
    });

    it("closes the dialog and calls onMissing on a 404", async () => {
        vi.mocked(service.reject).mockRejectedValueOnce(new ApiClientError(404, "Gone"));
        const { onClose, onMissing } = setup();
        type("Alasan");
        fireEvent.click(submitButton());
        await waitFor(() => expect(onMissing).toHaveBeenCalledOnce());
        expect(onClose).toHaveBeenCalledOnce();
    });

    it("shows the busy text and sends once for two clicks", async () => {
        let finish: (ticket: ReturnType<typeof makeTicket>) => void = () => {};
        vi.mocked(service.reject).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
        const { onClose } = setup();
        type("Alasan");
        const button = submitButton();
        fireEvent.click(button);
        fireEvent.click(button);
        const busy = await screen.findByRole("button", { name: "Menolak..." });
        expect(busy).toHaveProperty("disabled", true);
        fireEvent.click(busy);
        finish(makeTicket({ version: 6 }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.reject).toHaveBeenCalledOnce();
    });
});

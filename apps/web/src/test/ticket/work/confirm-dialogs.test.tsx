/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CloseConfirmDialog } from "@/features/ticket/work/components/close-confirm-dialog";
import { CloseNoResponseDialog } from "@/features/ticket/work/components/close-no-response-dialog";
import { StartConfirmDialog } from "@/features/ticket/work/components/start-confirm-dialog";
import * as service from "@/features/ticket/work/work.service";
import { ApiClientError } from "@/lib/api";
import { errorAtom, notificationAtom } from "@/shared/store";
import { makeTicket, stubFormObservers } from "../ticket.fixture";

vi.mock("@/features/ticket/work/work.service", () => ({ start: vi.fn(), close: vi.fn(), closeWithoutResponse: vi.fn() }));

beforeEach(() => { stubFormObservers(); });
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

const ticket = makeTicket({ version: 6, status: "in_progress" });

function setup(element: (handlers: { onClose: () => void; onMissing: () => void }) => ReactElement) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    const handlers = { onClose: vi.fn(), onMissing: vi.fn() };
    render(<Provider store={store}><QueryClientProvider client={client}>{element(handlers)}</QueryClientProvider></Provider>);
    return { ...handlers, store };
}

describe("start confirm dialog (AC10, D2)", () => {
    const element = (h: { onClose: () => void; onMissing: () => void }) => <StartConfirmDialog ticket={ticket} {...h} />;

    it("asks the question, names the ticket title, sends only the version, and toasts (AC10)", async () => {
        let finish: () => void = () => undefined;
        vi.mocked(service.start).mockReturnValueOnce(new Promise((resolve) => { finish = () => resolve({ ...ticket, version: 7 }); }));
        const { onClose, store } = setup(element);
        expect(screen.getByText("Mulai proses TKT-1087?")).toBeTruthy();
        expect(screen.getByText("VPN gudang")).toBeTruthy();
        expect(screen.getByText("Status berubah menjadi Diproses. Pemohon melihat bahwa tiket sedang dikerjakan.")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Mulai Proses" }));
        expect(await screen.findByRole("button", { name: "Memulai..." })).toBeTruthy();
        finish();
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.start).toHaveBeenCalledExactlyOnceWith(1087, { version: 6 });
        expect(store.get(notificationAtom).message).toBe("Tiket TKT-1087 mulai diproses");
    });

    it("sends one request for a double click", async () => {
        let finish: () => void = () => undefined;
        vi.mocked(service.start).mockReturnValueOnce(new Promise((resolve) => { finish = () => resolve(ticket); }));
        setup(element);
        const button = screen.getByRole("button", { name: "Mulai Proses" });
        fireEvent.click(button);
        fireEvent.click(button);
        await waitFor(() => expect(service.start).toHaveBeenCalledOnce());
        finish();
        await waitFor(() => expect(service.start).toHaveBeenCalledOnce());
    });

    it("toasts the reload text on a 409 and closes; Batal sends nothing", async () => {
        vi.mocked(service.start).mockRejectedValueOnce(new ApiClientError(409, "Conflict", { code: "STALE_VERSION" }));
        const { onClose, store } = setup(element);
        fireEvent.click(screen.getByRole("button", { name: "Mulai Proses" }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(store.get(errorAtom).message).toBe("Tiket sudah berubah. Data dimuat ulang.");
        cleanup();
        const second = setup(element);
        fireEvent.click(screen.getByRole("button", { name: "Batal" }));
        expect(second.onClose).toHaveBeenCalledOnce();
        expect(service.start).toHaveBeenCalledOnce();
    });

    it("keeps the dialog open with a message on a server error", async () => {
        vi.mocked(service.start).mockRejectedValueOnce(new ApiClientError(500, "Boom", {}));
        const { onClose } = setup(element);
        fireEvent.click(screen.getByRole("button", { name: "Mulai Proses" }));
        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });
});

describe("close confirm dialog (AC47, AC51, AC55)", () => {
    const resolved = { ...ticket, status: "resolved" as const, close_allowed_at: new Date("2027-01-18T03:00:00Z") };
    const element = (h: { onClose: () => void; onMissing: () => void }) => <CloseConfirmDialog ticket={resolved} {...h} />;

    it("warns that a closed ticket stays closed, sends only the version, and toasts (AC47)", async () => {
        vi.mocked(service.close).mockResolvedValueOnce({ ...resolved, status: "closed", version: 7 });
        const { onClose, store } = setup(element);
        expect(screen.getByText("Tiket yang ditutup tidak dapat dibuka lagi. Pemohon membuat tiket baru jika masalah muncul lagi.")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Tutup Tiket" }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.close).toHaveBeenCalledExactlyOnceWith(1087, { version: 6 });
        expect(store.get(notificationAtom).message).toBe("Tiket TKT-1087 ditutup");
    });

    it("shows the grace-period text with the server moment in Asia/Jakarta (AC51, AC55)", async () => {
        vi.mocked(service.close).mockRejectedValueOnce(new ApiClientError(409, "Conflict", {
            code: "GRACE_PERIOD_ACTIVE", details: { close_allowed_at: "2027-01-25T03:00:00.000Z" },
        }));
        const { onClose, store } = setup(element);
        fireEvent.click(screen.getByRole("button", { name: "Tutup Tiket" }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(store.get(errorAtom).message).toBe("Tiket belum dapat ditutup. Dapat ditutup mulai Senin, 25 Jan 2027, 10.00.");
    });

    it("falls back to the moment of the page when the conflict names none", async () => {
        vi.mocked(service.close).mockRejectedValueOnce(new ApiClientError(409, "Conflict", { code: "GRACE_PERIOD_ACTIVE" }));
        const { store } = setup(element);
        fireEvent.click(screen.getByRole("button", { name: "Tutup Tiket" }));
        await waitFor(() => expect(store.get(errorAtom).message).toBe("Tiket belum dapat ditutup. Dapat ditutup mulai Senin, 18 Jan 2027, 10.00."));
    });

    it("shows the reload toast for another 409", async () => {
        vi.mocked(service.close).mockRejectedValueOnce(new ApiClientError(409, "Conflict", { code: "STALE_VERSION" }));
        const { store, onClose } = setup(element);
        fireEvent.click(screen.getByRole("button", { name: "Tutup Tiket" }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(store.get(errorAtom).message).toBe("Tiket sudah berubah. Data dimuat ulang.");
    });
});

describe("close without response dialog (S10 AC19 to AC23)", () => {
    const waiting = { ...ticket, status: "waiting_requester" as const, no_response_close_at: new Date("2027-01-18T03:00:00Z") };
    const element = (h: { onClose: () => void; onMissing: () => void }) => <CloseNoResponseDialog ticket={waiting} {...h} />;
    const reasonBox = () => screen.getByRole("textbox", { name: /Alasan/ });
    const submit = () => fireEvent.click(screen.getByRole("button", { name: "Tutup Tiket" }));

    it("asks before discarding a dirty reason on Escape", async () => {
        const { onClose } = setup(element);
        fireEvent.change(reasonBox(), { target: { value: "Alasan" } });
        fireEvent.keyDown(reasonBox(), { key: "Escape" });
        expect(await screen.findByRole("dialog", { name: "Buang isian?" })).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("asks the question, shows the counter, sends the reason and the version (AC20)", async () => {
        vi.mocked(service.closeWithoutResponse).mockResolvedValueOnce({ ...waiting, status: "closed", version: 7 });
        const { onClose } = setup(element);
        expect(screen.getByText("Tutup TKT-1087 tanpa tanggapan?")).toBeTruthy();
        expect(screen.getByText("Pemohon dapat membaca alasan ini. Tiket yang ditutup tidak dapat dibuka lagi.")).toBeTruthy();
        const typed = "  Pemohon tidak menjawab.\nSudah diingatkan.  ";
        fireEvent.change(reasonBox(), { target: { value: typed } });
        expect(screen.getByText(`${typed.length}/1000`)).toBeTruthy();
        submit();
        expect(await screen.findByRole("button", { name: "Menutup..." })).toBeTruthy();
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.closeWithoutResponse).toHaveBeenCalledExactlyOnceWith(1087, {
            reason: "Pemohon tidak menjawab.\nSudah diingatkan.", version: 6,
        });
    });

    it("maps an empty reason to the field and sends nothing; the limit is 1000 (AC23)", async () => {
        setup(element);
        fireEvent.change(reasonBox(), { target: { value: "   " } });
        submit();
        expect(await screen.findByText("Alasan wajib diisi")).toBeTruthy();
        expect(service.closeWithoutResponse).not.toHaveBeenCalled();
        expect(reasonBox().getAttribute("maxlength")).toBe("1000");
    });

    it("shows the wait text with the moment on RESPONSE_WAIT_ACTIVE (AC19)", async () => {
        vi.mocked(service.closeWithoutResponse).mockRejectedValueOnce(new ApiClientError(409, "Conflict", { code: "RESPONSE_WAIT_ACTIVE" }));
        const { store, onClose } = setup(element);
        fireEvent.change(reasonBox(), { target: { value: "Alasan" } });
        submit();
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(store.get(errorAtom).message).toBe("Tiket belum dapat ditutup tanpa tanggapan. Dapat ditutup mulai Senin, 18 Jan 2027, 10.00.");
    });

    it("maps a 422 to the reason field; another 409 shows the reload toast; a double click sends one request", async () => {
        vi.mocked(service.closeWithoutResponse).mockRejectedValueOnce(new ApiClientError(422, "Invalid", {
            details: [{ path: ["reason"], message: "Alasan ditolak server" }],
        }));
        const first = setup(element);
        fireEvent.change(reasonBox(), { target: { value: "Alasan" } });
        submit();
        expect(await screen.findByText("Alasan ditolak server")).toBeTruthy();
        expect(first.onClose).not.toHaveBeenCalled();
        cleanup();

        vi.mocked(service.closeWithoutResponse).mockRejectedValueOnce(new ApiClientError(409, "Conflict", { code: "STALE_VERSION" }));
        const second = setup(element);
        fireEvent.change(reasonBox(), { target: { value: "Alasan" } });
        const button = screen.getByRole("button", { name: "Tutup Tiket" });
        fireEvent.click(button);
        fireEvent.click(button);
        await waitFor(() => expect(second.onClose).toHaveBeenCalledOnce());
        expect(second.store.get(errorAtom).message).toBe("Tiket sudah berubah. Data dimuat ulang.");
        expect(service.closeWithoutResponse).toHaveBeenCalledTimes(2);
    });

    it("drops the text only after confirming Batal", async () => {
        const { onClose } = setup(element);
        fireEvent.change(reasonBox(), { target: { value: "Alasan" } });
        fireEvent.click(screen.getByRole("button", { name: "Batal" }));
        expect(onClose).not.toHaveBeenCalled();
        expect(await screen.findByRole("dialog", { name: "Buang isian?" })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Buang" }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.closeWithoutResponse).not.toHaveBeenCalled();
    });
});

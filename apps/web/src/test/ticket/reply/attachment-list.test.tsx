/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketAttachmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { AttachmentList } from "@/features/ticket/reply/components/attachment-list";
import * as downloads from "@/features/ticket/reply/open-attachment";
import * as service from "@/features/ticket/reply/reply.service";
import { ApiClientError } from "@/lib/api";
import { errorAtom } from "@/shared/store";
import { createdAt } from "../ticket.fixture";

vi.mock("@/features/ticket/reply/reply.service", () => ({ issueLink: vi.fn() }));
vi.mock("@/features/ticket/reply/open-attachment", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/ticket/reply/open-attachment")>(),
    downloadAttachment: vi.fn(),
}));
afterEach(() => { vi.restoreAllMocks(); vi.resetAllMocks(); });

const url = "https://files.example.com/lampiran?token=abc";
const popupBlocked = "Browser memblokir jendela baru. Izinkan pop-up untuk membuka file.";

function attachment(kind: ResponseTicketAttachmentDTO["kind"], name: string): ResponseTicketAttachmentDTO {
    return { id: `${kind}-1`, kind, original_name: name, size_bytes: 2048, created_at: createdAt, deleted_at: null, removable: false };
}

function fakeTab(closed = false) {
    return { opener: {} as unknown, closed, close: vi.fn(), location: { replace: vi.fn() } };
}

function setup(file: ResponseTicketAttachmentDTO) {
    const store = createStore();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={store}><QueryClientProvider client={client}>
        <AttachmentList number={1087} files={[file]} onRemove={vi.fn()} />
    </QueryClientProvider></Provider>);
    return store;
}

describe("attachment list open", () => {
    it("shows the pop-up message and asks for no link when the browser blocks the pdf tab", async () => {
        const open = vi.spyOn(window, "open").mockReturnValue(null);
        const store = setup(attachment("pdf", "laporan.pdf"));
        fireEvent.click(screen.getByRole("button", { name: "Buka laporan.pdf" }));
        await waitFor(() => expect(store.get(errorAtom)).toMatchObject({ message: popupBlocked }));
        expect(open).toHaveBeenCalledExactlyOnceWith("about:blank", "_blank");
        expect(service.issueLink).not.toHaveBeenCalled();
        expect(downloads.downloadAttachment).not.toHaveBeenCalled();
    });

    it("detaches the opener of the pdf tab and sends it to the link", async () => {
        const tab = fakeTab();
        vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
        vi.mocked(service.issueLink).mockResolvedValue({ url } as Awaited<ReturnType<typeof service.issueLink>>);
        const store = setup(attachment("pdf", "laporan.pdf"));
        fireEvent.click(screen.getByRole("button", { name: "Buka laporan.pdf" }));
        await waitFor(() => expect(tab.location.replace).toHaveBeenCalledExactlyOnceWith(url));
        expect(tab.opener).toBeNull();
        expect(service.issueLink).toHaveBeenCalledExactlyOnceWith(1087, "pdf-1");
        expect(tab.close).not.toHaveBeenCalled();
        expect(store.get(errorAtom)).toMatchObject({ message: "" });
    });

    it("does not send a tab the person already closed to the link", async () => {
        const tab = fakeTab(true);
        vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
        vi.mocked(service.issueLink).mockResolvedValue({ url } as Awaited<ReturnType<typeof service.issueLink>>);
        setup(attachment("pdf", "laporan.pdf"));
        fireEvent.click(screen.getByRole("button", { name: "Buka laporan.pdf" }));
        await waitFor(() => expect(service.issueLink).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.getByRole("button", { name: "Buka laporan.pdf" })).toHaveProperty("disabled", false));
        expect(tab.location.replace).not.toHaveBeenCalled();
    });

    it("downloads a txt file without opening a tab", async () => {
        const open = vi.spyOn(window, "open");
        vi.mocked(service.issueLink).mockResolvedValue({ url } as Awaited<ReturnType<typeof service.issueLink>>);
        setup(attachment("txt", "hasil.txt"));
        fireEvent.click(screen.getByRole("button", { name: "Unduh hasil.txt" }));
        await waitFor(() => expect(downloads.downloadAttachment).toHaveBeenCalledExactlyOnceWith(url, "hasil.txt"));
        expect(open).not.toHaveBeenCalled();
    });

    it("closes the tab and shows the not-found message once for a 404 on a pdf", async () => {
        const tab = fakeTab();
        vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
        vi.mocked(service.issueLink).mockRejectedValue(new ApiClientError(404, "Not found"));
        const store = setup(attachment("pdf", "laporan.pdf"));
        fireEvent.click(screen.getByRole("button", { name: "Buka laporan.pdf" }));
        await waitFor(() => expect(tab.close).toHaveBeenCalledTimes(1));
        expect(store.get(errorAtom)).toMatchObject({ message: "File tidak ditemukan. Data dimuat ulang." });
        expect(tab.location.replace).not.toHaveBeenCalled();
    });

    it("closes the tab and shows a retry message for another failure on a pdf", async () => {
        const tab = fakeTab();
        vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
        vi.mocked(service.issueLink).mockRejectedValue(new ApiClientError(500, "Server error"));
        const store = setup(attachment("pdf", "laporan.pdf"));
        fireEvent.click(screen.getByRole("button", { name: "Buka laporan.pdf" }));
        await waitFor(() => expect(store.get(errorAtom)).toMatchObject({ message: "File tidak dapat dibuka. Coba lagi." }));
        expect(tab.close).toHaveBeenCalledTimes(1);
    });

    it("shows a retry message when a txt link fails and offers the button again", async () => {
        vi.mocked(service.issueLink).mockRejectedValue(new ApiClientError(500, "Server error"));
        const store = setup(attachment("txt", "hasil.txt"));
        fireEvent.click(screen.getByRole("button", { name: "Unduh hasil.txt" }));
        await waitFor(() => expect(store.get(errorAtom)).toMatchObject({ message: "File tidak dapat dibuka. Coba lagi." }));
        expect(screen.getByRole("button", { name: "Unduh hasil.txt" })).toHaveProperty("disabled", false);
        expect(downloads.downloadAttachment).not.toHaveBeenCalled();
    });

    it("keeps no viewer open after a 404 on a photo", async () => {
        vi.mocked(service.issueLink).mockRejectedValue(new ApiClientError(404, "Not found"));
        setup(attachment("png", "layar.png"));
        fireEvent.click(screen.getByRole("button", { name: "Buka layar.png" }));
        await waitFor(() => expect(service.issueLink).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });
});

/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PhotoViewerDialog } from "@/features/ticket/reply/components/photo-viewer-dialog";
import { ReplyDeleteDialog } from "@/features/ticket/reply/components/reply-delete-dialog";
import * as service from "@/features/ticket/reply/reply.service";

vi.mock("@/features/ticket/reply/reply.service", () => ({ remove: vi.fn(), removeAttachment: vi.fn() }));
afterEach(() => vi.resetAllMocks());

function renderDialog(node: ReactNode) {
    const client = new QueryClient();
    const store = createStore();
    return render(<Provider store={store}><QueryClientProvider client={client}>{node}</QueryClientProvider></Provider>);
}

describe("S3 file and reply dialogs", () => {
    it("names the attachments affected by a reply deletion and leaves them alone on cancel", () => {
        const onClose = vi.fn();
        const fileName = "<img src=x onerror=alert(1)>.png";
        renderDialog(<ReplyDeleteDialog number={1087} version={3}
            target={{ kind: "reply", id: "reply-1", label: "17 Des 2026, 10.00", fileNames: [fileName] }} onClose={onClose} />);
        expect(within(screen.getByRole("list", { name: "Lampiran yang akan dihapus" })).getByText(fileName)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Batal" }));
        expect(onClose).toHaveBeenCalledOnce();
        expect(service.remove).not.toHaveBeenCalled();
    });

    it("deletes only after confirmation and sends the displayed ticket version", async () => {
        const onClose = vi.fn();
        const attachment = {
            id: "file-1", kind: "txt", original_name: null,
            size_bytes: 1, created_at: new Date(), deleted_at: new Date(), removable: false,
        } as const;
        vi.mocked(service.removeAttachment).mockResolvedValueOnce(attachment);
        renderDialog(<ReplyDeleteDialog number={1087} version={3}
            target={{ kind: "attachment", id: "file-1", label: "log.txt" }} onClose={onClose} />);
        const dialog = within(screen.getByRole("dialog", { name: "Hapus lampiran log.txt?" }));
        expect(service.removeAttachment).not.toHaveBeenCalled();
        fireEvent.click(dialog.getByRole("button", { name: "Hapus" }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(service.removeAttachment).toHaveBeenCalledExactlyOnceWith(1087, "file-1", { version: 3 });
    });

    it("opens a retry path after a photo fails to load", () => {
        const retry = vi.fn();
        renderDialog(<PhotoViewerDialog name="foto.png" url="https://files.example.test/foto.png"
            failed={false} onRetry={retry} onClose={vi.fn()} />);
        fireEvent.error(screen.getByAltText("foto.png"));
        expect(screen.getByText(/Foto tidak dapat dimuat/)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
        expect(retry).toHaveBeenCalledOnce();
    });
});

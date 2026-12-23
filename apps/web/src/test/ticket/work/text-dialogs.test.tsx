/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RequestInfoDialog } from "@/features/ticket/work/components/request-info-dialog";
import { ResolveDialog } from "@/features/ticket/work/components/resolve-dialog";
import { StillBrokenDialog } from "@/features/ticket/work/components/still-broken-dialog";
import * as service from "@/features/ticket/work/work.service";
import { ApiClientError } from "@/lib/api";
import { makeTicket, stubFormObservers } from "../ticket.fixture";

vi.mock("@/features/ticket/work/work.service", () => ({ requestInfo: vi.fn(), resolve: vi.fn(), reopen: vi.fn() }));

beforeEach(() => { stubFormObservers(); });
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

const ticket = makeTicket({ version: 4 });
const okResult = { ...ticket, version: 5, replayed: false };

function setup(element: (handlers: { onClose: () => void; onMissing: () => void }) => ReactElement) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const handlers = { onClose: vi.fn(), onMissing: vi.fn() };
    render(<Provider store={createStore()}><QueryClientProvider client={client}>{element(handlers)}</QueryClientProvider></Provider>);
    return handlers;
}
const typeText = (name: RegExp, value: string) => fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cases = [
    { name: "request info", label: /Pertanyaan/, word: "Pertanyaan", submit: "Kirim Pertanyaan", busy: "Mengirim...", fn: service.requestInfo,
        render: (h: { onClose: () => void; onMissing: () => void }) => <RequestInfoDialog ticket={ticket} {...h} /> },
    { name: "resolve", label: /Solusi/, word: "Solusi", submit: "Tandai Selesai", busy: "Menyimpan...", fn: service.resolve,
        render: (h: { onClose: () => void; onMissing: () => void }) => <ResolveDialog ticket={ticket} {...h} /> },
    { name: "still broken", label: /Penjelasan/, word: "Penjelasan", submit: "Kirim", busy: "Mengirim...", fn: service.reopen,
        render: (h: { onClose: () => void; onMissing: () => void }) => <StillBrokenDialog ticket={ticket} {...h} /> },
] as const;

describe.each(cases)("$name dialog", ({ label, word, submit, busy, fn, render: element }) => {
    it("asks before discarding dirty text on Escape", async () => {
        const { onClose } = setup(element);
        typeText(label, "Teks belum selesai");
        fireEvent.keyDown(screen.getByRole("textbox", { name: label }), { key: "Escape" });
        expect(await screen.findByRole("dialog", { name: "Buang isian?" })).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("asks before discarding an attachment without text", async () => {
        const { onClose } = setup(element);
        const input = document.querySelector<HTMLInputElement>('input[type="file"]');
        if (!input) throw new Error("dropzone input missing");
        fireEvent.change(input, { target: { files: [new File(["data"], "log.txt", { type: "text/plain" })] } });
        fireEvent.keyDown(screen.getByRole("textbox", { name: label }), { key: "Escape" });
        expect(await screen.findByRole("dialog", { name: "Buang isian?" })).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });
    it("sends the body, the version, one key, and no file, then closes (AC16, AC19, AC21)", async () => {
        vi.mocked(fn).mockResolvedValueOnce(okResult);
        const { onClose } = setup(element);
        typeText(label, "  Teks  dengan spasi.\nBaris dua  ");
        fireEvent.click(screen.getByRole("button", { name: submit }));
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(fn).toHaveBeenCalledExactlyOnceWith(1087,
            { body: "Teks  dengan spasi.\nBaris dua", version: 4, idempotency_key: expect.stringMatching(uuid) }, []);
    });

    it("shows the busy text and sends one request for a double click (AC66)", async () => {
        let finish: (value: typeof okResult) => void = () => undefined;
        vi.mocked(fn).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
        const { onClose } = setup(element);
        typeText(label, "Teks");
        const button = screen.getByRole("button", { name: submit });
        fireEvent.click(button);
        fireEvent.click(button);
        expect(await screen.findByRole("button", { name: busy })).toBeTruthy();
        expect(fn).toHaveBeenCalledOnce();
        finish(okResult);
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    });

    it("maps a blank text to the field and sends nothing (AC17, AC22)", async () => {
        const { onClose } = setup(element);
        typeText(label, "   ");
        fireEvent.click(screen.getByRole("button", { name: submit }));
        expect(await screen.findByText(`${word} wajib diisi`)).toBeTruthy();
        expect(screen.queryByText(/Isi balasan/)).toBeNull();
        expect(fn).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    // QA r4: the Minta Info dialog showed the reply label ("Isi balasan ...") under the field Pertanyaan.
    it("names its own field in the control character message, never the reply label", async () => {
        const { onClose } = setup(element);
        typeText(label, "a\u0001b");
        fireEvent.click(screen.getByRole("button", { name: submit }));
        expect(await screen.findByText(new RegExp(`^${word} tidak boleh memuat karakter kontrol`))).toBeTruthy();
        expect(screen.queryByText(/Isi balasan/)).toBeNull();
        expect(fn).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("maps a 422 with field details to the text field and keeps the dialog open", async () => {
        vi.mocked(fn).mockRejectedValueOnce(new ApiClientError(422, "Invalid", { details: [{ path: ["body"], message: "Teks ditolak server" }] }));
        const { onClose } = setup(element);
        typeText(label, "Teks");
        fireEvent.click(screen.getByRole("button", { name: submit }));
        expect(await screen.findByText("Teks ditolak server")).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("maps a 422 on a file to the file row and keeps the text (AC24, AC25)", async () => {
        vi.mocked(fn).mockRejectedValueOnce(new ApiClientError(422, "Invalid", { details: [{ path: ["files", 0], message: "bad" }] }));
        const { onClose } = setup(element);
        const file = new File(["data"], "log.txt", { type: "text/plain" });
        const input = document.querySelector<HTMLInputElement>('input[type="file"]');
        if (!input) throw new Error("dropzone input missing");
        fireEvent.change(input, { target: { files: [file] } });
        typeText(label, "Teks");
        fireEvent.click(screen.getByRole("button", { name: submit }));
        expect(await screen.findByText(/File log\.txt tidak dapat diterima/)).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
        expect(vi.mocked(fn).mock.calls[0]?.[2]).toEqual([file]);
    });

    it("closes on a 409 and calls onMissing on a 404; Batal changes nothing", async () => {
        vi.mocked(fn).mockRejectedValueOnce(new ApiClientError(409, "Conflict", { code: "STALE_VERSION" }));
        const first = setup(element);
        typeText(label, "Teks");
        fireEvent.click(screen.getByRole("button", { name: submit }));
        await waitFor(() => expect(first.onClose).toHaveBeenCalledOnce());
        expect(first.onMissing).not.toHaveBeenCalled();
        cleanup();

        vi.mocked(fn).mockRejectedValueOnce(new ApiClientError(404, "Not found", {}));
        const second = setup(element);
        typeText(label, "Teks");
        fireEvent.click(screen.getByRole("button", { name: submit }));
        await waitFor(() => expect(second.onMissing).toHaveBeenCalledOnce());
        cleanup();

        const third = setup(element);
        fireEvent.click(screen.getByRole("button", { name: "Batal" }));
        expect(third.onClose).toHaveBeenCalledOnce();
        expect(fn).toHaveBeenCalledTimes(2);
    });

    it("reuses the key on a retry of the same input and uses a new key after a changed text (FS10, L035)", async () => {
        vi.mocked(fn).mockRejectedValue(new ApiClientError(500, "Boom", {}));
        setup(element);
        typeText(label, "Teks satu");
        fireEvent.click(screen.getByRole("button", { name: submit }));
        await waitFor(() => expect(fn).toHaveBeenCalledTimes(1));
        await screen.findByRole("alert");
        fireEvent.click(screen.getByRole("button", { name: submit }));
        await waitFor(() => expect(fn).toHaveBeenCalledTimes(2));
        await waitFor(() => expect((screen.getByRole("button", { name: submit }) as HTMLButtonElement).disabled).toBe(false));
        typeText(label, "Teks dua");
        fireEvent.click(screen.getByRole("button", { name: submit }));
        await waitFor(() => expect(fn).toHaveBeenCalledTimes(3));
        const keys = vi.mocked(fn).mock.calls.map((call) => call[1].idempotency_key);
        expect(keys[0]).toBe(keys[1]);
        expect(keys[2]).not.toBe(keys[0]);
    });
});

describe("still broken dialog text", () => {
    it("names the password rule and the return status (still broken ui.md)", () => {
        setup((h) => <StillBrokenDialog ticket={ticket} {...h} />);
        expect(screen.getByText("Jangan menulis kata sandi.")).toBeTruthy();
        expect(screen.getByText("Tiket kembali ke Staf IT dengan status Diproses.")).toBeTruthy();
        expect(screen.getByText("Masih Bermasalah TKT-1087")).toBeTruthy();
    });
});

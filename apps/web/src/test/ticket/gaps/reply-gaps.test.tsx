/** @vitest-environment jsdom */
// Scope: these tests prove the FE half of AC5, AC12, AC42, AC60, and AC61: the limit message and the sent body, the sender name and role, the
// Jakarta time, and the photo viewer. The reply service and the link service are mocked, so the stored reply and the link answer are
// backend-proven: docs/reviews/2026-12-16-ticket-reply-attachment-be-security.md.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseTicketReplyDTO } from "@ticketing/shared/ticket/reply/reply.schema";
import { ReplyComposer } from "@/features/ticket/reply/components/reply-composer";
import { ReplyThread } from "@/features/ticket/reply/components/reply-thread";
import * as service from "@/features/ticket/reply/reply.service";
import { makeTicket, stubFormObservers } from "../ticket.fixture";

vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn(), post: vi.fn(), issueLink: vi.fn() }));

const photoUrl = "https://files.example.com/foto?token=abc123";
const created = { replayed: false } as never; // reason: the composer reads only `replayed`

beforeEach(() => { stubFormObservers(); });
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

function client() {
    return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function renderComposer() {
    const onSent = vi.fn();
    render(<Provider store={createStore()}><QueryClientProvider client={client()}>
        <ReplyComposer number={7} version={2} onSent={onSent} />
    </QueryClientProvider></Provider>);
    return onSent;
}
const box = () => screen.getByRole("textbox", { name: /Balasan/ });
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const send = () => fireEvent.click(screen.getByRole("button", { name: "Balas" }));

function reply(overrides: Partial<ResponseTicketReplyDTO>): ResponseTicketReplyDTO {
    return {
        id: "r1", sender: { name: "Rina" }, sender_role: "requester", kind: "reply", body: "Isi balasan",
        created_at: new Date("2026-12-16T03:00:00Z"), deleted_at: null, removable: false, attachments: [], ...overrides,
    };
}

function renderThread(items: ResponseTicketReplyDTO[]) {
    vi.mocked(service.list).mockResolvedValue({ items, total: items.length, page: 1, take: 20, query: { page: 1, take: 20 } });
    render(<Provider store={createStore()}><QueryClientProvider client={client()}>
        <ReplyThread ticket={makeTicket({ number: 7, allowed_actions: [] })} page={1} onPageChange={vi.fn()} onRemove={vi.fn()} />
    </QueryClientProvider></Provider>);
}

describe("ticket reply gaps: composer", () => {
    it("AC5: a text of 2000 characters is sent, and 2000 plus 2 spaces is sent trimmed to 2000", async () => {
        vi.mocked(service.post).mockResolvedValue(created);
        const onSent = renderComposer();
        type("a".repeat(2000));
        send();
        await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
        expect(vi.mocked(service.post).mock.calls[0]![1].body).toBe("a".repeat(2000));
        await waitFor(() => expect(box()).toHaveProperty("value", ""));
        type(`${"a".repeat(2000)}  `);
        send();
        await waitFor(() => expect(onSent).toHaveBeenCalledTimes(2));
        expect(vi.mocked(service.post).mock.calls[1]![1].body).toBe("a".repeat(2000));
        expect(screen.queryByText("Isi balasan maksimal 2000 karakter")).toBeNull();
    });

    it("AC5: a text of 2001 characters shows the shared message and sends nothing", async () => {
        renderComposer();
        type("a".repeat(2001));
        send();
        expect(await screen.findByText("Isi balasan maksimal 2000 karakter")).toBeTruthy();
        expect(service.post).not.toHaveBeenCalled();
    });
});

describe("ticket reply gaps: thread", () => {
    it("AC12: two replies of Rina show the sender name and the role label on each row", async () => {
        renderThread([
            reply({ id: "a", body: "Balasan pertama" }),
            reply({ id: "b", body: "Balasan kedua" }),
            reply({ id: "c", sender: { name: "Sari" }, sender_role: "it_staff", body: "Dari staf" }),
            reply({ id: "d", sender: { name: "Adi" }, sender_role: "it_admin", body: "Dari admin" }),
        ]);
        await screen.findByText("Balasan kedua");
        const rows = screen.getAllByRole("listitem");
        expect(rows).toHaveLength(4);
        expect(rows[0]!.textContent).toContain("Rina · Pemohon");
        expect(rows[1]!.textContent).toContain("Rina · Pemohon");
        expect(rows[2]!.textContent).toContain("Sari · Staf IT");
        expect(rows[3]!.textContent).toContain("Adi · Admin IT");
    });

    it("AC42: a reply posted at 2026-12-16 03:00 UTC shows 10.00 (Asia/Jakarta)", async () => {
        renderThread([reply({ body: "Jam sepuluh", created_at: new Date("2026-12-16T03:00:00Z") })]);
        await screen.findByText("Jam sepuluh");
        const row = screen.getByRole("listitem");
        expect(within(row).getByText(/10\.00/).textContent).toBe("16 Des 2026, 10.00");
        expect(row.textContent).not.toContain("03.00");
    });
});

describe("ticket reply gaps: photo viewer", () => {
    const file = { id: "f1", kind: "png" as const, original_name: "foto.png", size_bytes: 2048, created_at: new Date("2026-12-16T03:00:00Z"), deleted_at: null, removable: false };

    it("AC60: Buka on foto.png opens a dialog with the name and the image from the link, and no address in the text", async () => {
        vi.mocked(service.issueLink).mockResolvedValue({ url: photoUrl } as never); // reason: only `url` is read
        renderThread([reply({ body: "Lihat foto", attachments: [file] })]);
        fireEvent.click(await screen.findByRole("button", { name: "Buka foto.png" }));
        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByRole("heading", { name: "foto.png" })).toBeTruthy();
        const image = await within(dialog).findByRole("img", { name: "foto.png" });
        expect(image.getAttribute("src")).toBe(photoUrl);
        expect(service.issueLink).toHaveBeenCalledExactlyOnceWith(7, "f1");
        expect(dialog.textContent).not.toContain("files.example.com");
        expect(dialog.textContent).not.toContain("token=");
        expect(document.body.textContent).not.toContain("files.example.com");
    });

    it("AC61: Tutup closes the dialog, the thread stays, and no request is sent", async () => {
        vi.mocked(service.issueLink).mockResolvedValue({ url: photoUrl } as never); // reason: only `url` is read
        renderThread([reply({ body: "Lihat foto", attachments: [file] })]);
        fireEvent.click(await screen.findByRole("button", { name: "Buka foto.png" }));
        const dialog = await screen.findByRole("dialog");
        await within(dialog).findByRole("img", { name: "foto.png" });
        const listCalls = vi.mocked(service.list).mock.calls.length;
        // The dialog has the footer button and the corner X, both named "Tutup"; press the visible footer one.
        const footerClose = within(dialog).getAllByRole("button", { name: "Tutup" }).find((item) => !item.querySelector("svg"));
        fireEvent.click(footerClose!);
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(screen.getByText("Lihat foto")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Buka foto.png" })).toBeTruthy();
        expect(service.issueLink).toHaveBeenCalledTimes(1);
        expect(service.list).toHaveBeenCalledTimes(listCalls);
        expect(service.post).not.toHaveBeenCalled();
    });
});

/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TICKET_ATTACHMENT_MAX_BYTES } from "@ticketing/shared/ticket/ticket.schema";
import { TicketCreatePage } from "@/features/ticket/components/ticket-create-page";
import * as service from "@/features/ticket/ticket.service";
import { ApiClientError } from "@/lib/api";
import { hasUnsavedFormTextAtom } from "@/lib/unsaved-form";
import { makeTicket, category, stubFormObservers } from "./ticket.fixture";

const router = vi.hoisted(() => ({
    navigate: vi.fn(), blocker: vi.fn().mockReturnValue({ status: "idle" }),
}));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: string }) => <a href={to}>{children}</a>,
    useBlocker: router.blocker,
    useNavigate: () => router.navigate,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ create: vi.fn(), categories: vi.fn() }));

const saved = { ...makeTicket({ number: 12, title: "VPN", description: "Terputus" }), replayed: false };
beforeEach(() => {
    stubFormObservers();
    vi.mocked(service.categories).mockResolvedValue({ items: [category] });
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

function setup() {
    const store = createStore();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const result = render(<Provider store={store}><QueryClientProvider client={client}><TicketCreatePage /></QueryClientProvider></Provider>);
    return { ...result, store };
}

async function fillValidForm() {
    fireEvent.change(screen.getByRole("textbox", { name: /Judul/ }), { target: { value: " VPN " } });
    fireEvent.click(screen.getByRole("radio", { name: "Error Sistem" }));
    const categoryTrigger = screen.getByRole("combobox", { name: /Kategori/ });
    await waitFor(() => expect(categoryTrigger).toHaveProperty("disabled", false));
    fireEvent.click(categoryTrigger);
    fireEvent.click(await screen.findByRole("option", { name: "Jaringan" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Deskripsi/ }), { target: { value: "Terputus" } });
}

describe("Buat Tiket", () => {
    it("ticket AC67: Jenis Permintaan shows the five software types in order", () => {
        setup();
        const names = screen.getAllByRole("radio").map((radio) => document.getElementById(radio.getAttribute("aria-labelledby") ?? "")?.textContent);
        expect(names).toEqual(["Error Sistem", "Permintaan Perubahan", "Permintaan Akses", "Pengembangan Baru", "Pengadaan"]);
    });

    it("ticket AC70: no example names a printer; Pengadaan names software and hardware", () => {
        setup();
        const form = document.body.textContent ?? "";
        expect(form).not.toMatch(/printer/i);
        expect(screen.getByText("Lisensi software, langganan aplikasi, laptop atau server baru")).toBeTruthy();
        expect(screen.getByText("Transaksi POS gagal disimpan, laporan ERP tidak muncul")).toBeTruthy();
    });

    it("AC39: tells under Judul that every employee sees the title in the IT calendar", () => {
        setup();
        const text = "Judul dapat dilihat semua karyawan di kalender IT. Jangan menulis data rahasia.";
        const hint = screen.getByText(text);
        expect(screen.getByRole("textbox", { name: /Judul/ }).getAttribute("aria-describedby")).toContain(hint.id);
    });

    it("keeps actions outside the scrolling fields so they cannot cover attachments (DS-F06)", () => {
        setup();
        const add = screen.getByRole("button", { name: "Tambah File" });
        const fields = add.closest(".overflow-y-auto");
        const footer = screen.getByRole("button", { name: "Buat Tiket" }).closest("footer");
        expect(fields).toBeTruthy();
        expect(footer).toBeTruthy();
        expect(fields?.nextElementSibling).toBe(footer);
        expect(footer?.classList.contains("shrink-0")).toBe(true);
        expect(footer?.contains(screen.getByRole("button", { name: "Batal" }))).toBe(true);
    });

    it("clips the absolute sr-only attachment labels inside the scrolling fields, so the page does not scroll", () => {
        setup();
        const fields = screen.getByRole("button", { name: "Tambah File" }).closest(".overflow-y-auto");
        const attachments = screen.getByRole("group", { name: "Lampiran" });
        const legend = attachments.querySelector("legend");
        const count = within(attachments).getByRole("status").querySelector(".sr-only");
        // An absolute child escapes an overflow container that is not its containing block and grows the document.
        for (const label of [legend, count]) {
            expect(label?.classList.contains("sr-only")).toBe(true);
            expect(fields?.contains(label ?? null)).toBe(true);
        }
        expect(fields?.classList.contains("relative")).toBe(true);
    });

    // R3-3, WAI-ARIA radio group: ArrowDown and ArrowRight move to the next radio AND select it; ArrowUp and ArrowLeft go back.
    it.each(["ArrowDown", "ArrowRight"])("%s on Jenis Permintaan moves the focus and selects the next radio (R3-3)", async (key) => {
        setup();
        const radios = screen.getAllByRole("radio");
        expect(radios.length).toBeGreaterThan(2);
        fireEvent.click(radios[0]!);
        expect(radios[0]!.getAttribute("aria-checked")).toBe("true");
        radios[0]!.focus();
        fireEvent.keyDown(radios[0]!, { key });
        await waitFor(() => expect(radios[1]!.getAttribute("aria-checked")).toBe("true"));
        expect(radios[0]!.getAttribute("aria-checked")).toBe("false");
        expect(document.activeElement).toBe(radios[1]);
    });

    it.each(["ArrowUp", "ArrowLeft"])("%s on Jenis Permintaan moves back and selects the previous radio (R3-3)", async (key) => {
        setup();
        const radios = screen.getAllByRole("radio");
        fireEvent.click(radios[1]!);
        radios[1]!.focus();
        fireEvent.keyDown(radios[1]!, { key });
        await waitFor(() => expect(radios[0]!.getAttribute("aria-checked")).toBe("true"));
        expect(document.activeElement).toBe(radios[0]);
    });

    it("blocks discard only for non-blank text and clears the flag on exit", () => {
        const { store, unmount } = setup();
        const title = screen.getByRole("textbox", { name: /Judul/ });
        fireEvent.change(title, { target: { value: " " } });
        expect(store.get(hasUnsavedFormTextAtom)).toBe(false);
        fireEvent.change(title, { target: { value: "VPN" } });
        expect(store.get(hasUnsavedFormTextAtom)).toBe(true);
        const config = router.blocker.mock.lastCall?.[0];
        expect(config.enableBeforeUnload).toBe(false);
        expect(config.shouldBlockFn({ current: { pathname: "/ticket/new" }, next: { pathname: "/ticket" } })).toBe(true);
        unmount();
        expect(store.get(hasUnsavedFormTextAtom)).toBe(false);
    });

    it("keeps the key after a retryable failure and rotates it after a conflict", async () => {
        vi.mocked(service.create)
            .mockRejectedValueOnce(new ApiClientError(500, "Server error"))
            .mockRejectedValueOnce(new ApiClientError(409, "Conflict"))
            .mockResolvedValueOnce({ ...saved, allowed_actions: [] });
        const { store } = setup();
        await fillValidForm();
        const submit = screen.getByRole("button", { name: "Buat Tiket" });

        fireEvent.click(submit);
        await screen.findByText("Tiket tidak dapat dibuat. Coba lagi.");
        fireEvent.click(submit);
        await screen.findByText(/Tiket dari isian ini sudah dibuat/);
        fireEvent.click(submit);
        await waitFor(() => expect(router.navigate).toHaveBeenCalledWith({ to: "/ticket/$number", params: { number: "12" }, ignoreBlocker: true }));
        const bodies = vi.mocked(service.create).mock.calls.map(([body]) => body);
        expect(bodies).toHaveLength(3);
        expect(bodies[1]).toEqual(bodies[0]);
        expect(bodies[2]).toMatchObject({ title: "VPN", description: "Terputus", type: "incident", category_id: category.id });
        expect(bodies[2].idempotency_key).not.toBe(bodies[0].idempotency_key);
        expect(store.get(hasUnsavedFormTextAtom)).toBe(false);
    });

    it("keeps server validation on the field and retains the submitted draft", async () => {
        vi.mocked(service.create).mockRejectedValueOnce(new ApiClientError(422, "Invalid", {
            details: [{ path: ["title"], message: "Judul tidak valid." }],
        }));
        setup();
        await fillValidForm();
        fireEvent.click(screen.getByRole("button", { name: "Buat Tiket" }));
        expect(await screen.findByText("Judul tidak valid.")).toBeTruthy();
        expect(screen.getByRole("textbox", { name: /Judul/ })).toHaveProperty("value", " VPN ");
        expect(router.navigate).not.toHaveBeenCalled();
    });
});

describe("Buat Tiket attachments", () => {
    const pdf = () => new File(["PDF"], "catatan.pdf", { type: "application/pdf" });
    const png = () => new File(["PNG"], "layar.png", { type: "image/png" });
    const txt = () => new File(["ok"], "hasil.txt", { type: "text/plain" });

    function addFiles(files: File[]) {
        const input = document.querySelector("input[type='file']") as HTMLInputElement;
        fireEvent.change(input, { target: { files } });
    }

    it("lists the names of the added files", () => {
        setup();
        addFiles([pdf(), png()]);
        expect(screen.getByText("catatan.pdf")).toBeTruthy();
        expect(screen.getByText("layar.png")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Keluarkan catatan.pdf" })).toBeTruthy();
    });

    it("adds a file dropped on the zone", () => {
        setup();
        const zone = screen.getByText(/Seret file ke sini/).parentElement as HTMLElement;
        fireEvent.drop(zone, { dataTransfer: { files: [txt()] } });
        expect(screen.getByText("hasil.txt")).toBeTruthy();
    });

    it("rejects a fourth file with the count message and keeps the accepted files (AC22)", () => {
        setup();
        addFiles([pdf(), png(), txt()]);
        addFiles([new File(["x"], "lagi.pdf", { type: "application/pdf" })]);
        expect(screen.getByRole("alert").textContent).toBe("Maksimal 3 file. Keluarkan satu file dulu.");
        expect(screen.queryByText("lagi.pdf")).toBeNull();
        expect(screen.getByText("catatan.pdf")).toBeTruthy();
        expect(screen.getByText("hasil.txt")).toBeTruthy();
    });

    it.each([
        ["an oversize file", () => new File([new Uint8Array(TICKET_ATTACHMENT_MAX_BYTES + 1)], "besar.pdf", { type: "application/pdf" }),
            "besar.pdf lebih dari 5 MB. Pilih file yang lebih kecil."],
        ["an empty file", () => new File([], "kosong.txt", { type: "text/plain" }), "kosong.txt kosong. Pilih file lain."],
        ["a wrong type", () => new File(["MZ"], "program.exe", { type: "application/octet-stream" }),
            "program.exe bukan PDF, JPG, PNG, atau TXT. Pilih file lain."],
    ])("rejects %s with its message and does not add it", (_name, make, message) => {
        setup();
        const file = make();
        addFiles([file]);
        expect(screen.getByRole("alert").textContent).toBe(message);
        expect(screen.queryByRole("button", { name: `Keluarkan ${file.name}` })).toBeNull();
    });

    it("removes a file with Keluarkan and clears the message (AC31)", () => {
        setup();
        addFiles([pdf(), png()]);
        addFiles([new File(["MZ"], "program.exe")]);
        expect(screen.getByRole("alert")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Keluarkan catatan.pdf" }));
        expect(screen.queryByText("catatan.pdf")).toBeNull();
        expect(screen.getByText("layar.png")).toBeTruthy();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("sends only the accepted files to the create call", async () => {
        vi.mocked(service.create).mockResolvedValueOnce({ ...saved, allowed_actions: [] });
        setup();
        await fillValidForm();
        const kept = png();
        addFiles([pdf(), kept]);
        addFiles([new File(["MZ"], "program.exe")]);
        fireEvent.click(screen.getByRole("button", { name: "Keluarkan catatan.pdf" }));
        fireEvent.click(screen.getByRole("button", { name: "Buat Tiket" }));
        await waitFor(() => expect(router.navigate).toHaveBeenCalled());
        expect(service.create).toHaveBeenCalledTimes(1);
        const [body, files] = vi.mocked(service.create).mock.calls[0] as Parameters<typeof service.create>;
        expect(body).toMatchObject({ title: "VPN", description: "Terputus", type: "incident", category_id: category.id });
        expect(files).toEqual([kept]);
        expect(files[0]).toBe(kept);
    });
});

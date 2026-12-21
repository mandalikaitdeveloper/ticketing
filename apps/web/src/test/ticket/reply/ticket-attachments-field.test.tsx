// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { TicketAttachmentsField } from "@/features/ticket/reply/components/ticket-attachments-field";

vi.mock("@/lib/ssr", () => ({ backendOrigin: () => "", forwardedCookieHeader: () => null }));
afterEach(cleanup);

function Attachments({ compact = false }: { compact?: boolean }) {
    const [files, setFiles] = useState<File[]>([]);
    const [error, setError] = useState<string>();
    return <TicketAttachmentsField files={files} compact={compact} disabled={false} error={error}
        onChange={setFiles} onError={setError} />;
}

it("updates the count and re-enables adding files after removing one", () => {
    render(<Attachments compact />);
    const group = screen.getByRole("group", { name: "Lampiran" });
    group.scrollIntoView = vi.fn();
    const add = screen.getByRole("button", { name: "Tambah File" });
    const input = group.querySelector('input[type="file"]')!;
    const files = ["a", "b", "c"].map(name => new File([name], `${name}.txt`, { type: "text/plain" }));

    expect(screen.getByRole("status").textContent).toContain("(0/3)");
    fireEvent.change(input, { target: { files } });
    expect(screen.getByRole("status").textContent).toContain("(3/3)");
    expect(add.hasAttribute("disabled")).toBe(true);
    expect(group.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });

    fireEvent.click(screen.getByRole("button", { name: "Keluarkan b.txt" }));
    expect(screen.getByRole("status").textContent).toContain("(2/3)");
    expect(add.hasAttribute("disabled")).toBe(false);
    fireEvent.drop(add, { dataTransfer: { files: [new File(["x"], "x.exe")] } });
    expect(screen.getByRole("alert").textContent).toContain("x.exe");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
});

it("retains the original file picker for replies and work dialogs", () => {
    render(<Attachments />);
    expect(screen.getByRole("button", { name: "Pilih File" })).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
});

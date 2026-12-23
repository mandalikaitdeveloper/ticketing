/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

// FQ03: a component test mocks the feature hook module, the boundary below the component.
const mocks = vi.hoisted(() => ({
    mutate: vi.fn(),
    useCleanStatus: vi.fn(),
}));
vi.mock("@/features/activity-log/use.activity-log", () => ({
    useActionCleanActivityLogs: () => ({ mutate: mocks.mutate, isPending: false, jobId: "job-1", resetJob: vi.fn() }),
    useCleanStatus: mocks.useCleanStatus,
}));

import { CleanActivityLogDialog } from "@/features/activity-log/components/clean-dialog";

function renderDialog(onClose = vi.fn()) {
    render(<CleanActivityLogDialog open onClose={onClose} />);
    return onClose;
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("CleanActivityLogDialog", () => {
    test("the custom days label names the number input", () => {
        mocks.useCleanStatus.mockReturnValue({ data: undefined });
        renderDialog();

        expect(screen.getByLabelText("Atau jumlah hari kustom")).toBe(screen.getByRole("spinbutton"));
    });

    test("the default mode sends olderThan with 30 days", async () => {
        mocks.useCleanStatus.mockReturnValue({ data: undefined });
        renderDialog();

        fireEvent.click(screen.getByRole("button", { name: "Bersihkan" }));

        await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
        expect(mocks.mutate.mock.calls[0]?.[0]).toEqual({ mode: "olderThan", days: 30 });
    });

    test("a day preset changes the days sent", async () => {
        mocks.useCleanStatus.mockReturnValue({ data: undefined });
        renderDialog();

        fireEvent.click(screen.getByRole("button", { name: "90 hari" }));
        fireEvent.click(screen.getByRole("button", { name: "Bersihkan" }));

        await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
        expect(mocks.mutate.mock.calls[0]?.[0]).toEqual({ mode: "olderThan", days: 90 });
    });

    test("the purge of all logs needs the typed confirmation HAPUS SEMUA", async () => {
        mocks.useCleanStatus.mockReturnValue({ data: undefined });
        renderDialog();

        fireEvent.click(screen.getByRole("button", { name: /Semua log/ }));
        fireEvent.click(screen.getByRole("button", { name: "Purge Semua" }));
        expect(await screen.findByText("Konfirmasi tidak cocok")).toBeTruthy();
        expect(mocks.mutate).not.toHaveBeenCalled();

        fireEvent.change(screen.getByPlaceholderText("HAPUS SEMUA"), { target: { value: "HAPUS SEMUA" } });
        fireEvent.click(screen.getByRole("button", { name: "Purge Semua" }));

        await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
        expect(mocks.mutate.mock.calls[0]?.[0]).toEqual({ mode: "all" });
    });

    test("while the job runs, the dialog shows the progress and Batal is disabled", () => {
        mocks.useCleanStatus.mockReturnValue({ data: { jobId: "job-1", status: "active", deleted: undefined } });
        const onClose = renderDialog();

        expect(screen.getByText(/Memproses pembersihan/)).toBeTruthy();
        const cancel = screen.getByRole("button", { name: "Batal" }) as HTMLButtonElement;
        expect(cancel.disabled).toBe(true);
        fireEvent.click(cancel);
        expect(onClose).not.toHaveBeenCalled();
    });

    test("after the job completes, the dialog shows the deleted count and Tutup closes it", () => {
        mocks.useCleanStatus.mockReturnValue({ data: { jobId: "job-1", status: "completed", deleted: 12 } });
        const onClose = renderDialog();

        expect(screen.getByText("12")).toBeTruthy();
        expect(screen.getByText(/log dihapus/)).toBeTruthy();
        // The dialog has two buttons named Tutup: the corner close icon and the footer button.
        const closers = screen.getAllByRole("button", { name: "Tutup" });
        expect(closers.length).toBeGreaterThanOrEqual(1);
        fireEvent.click(closers[closers.length - 1] as HTMLElement);
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

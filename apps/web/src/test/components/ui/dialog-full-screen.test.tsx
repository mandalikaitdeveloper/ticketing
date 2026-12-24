// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/dialog/dialog.confirm";

afterEach(cleanup);

const layoutClasses = ["max-sm:h-dvh", "max-sm:max-h-dvh", "max-sm:max-w-full", "max-sm:rounded-none", "max-sm:flex", "max-sm:flex-col"];

function Example({ fullScreenBelowSm }: { fullScreenBelowSm?: boolean }) {
    return <Dialog open><DialogContent {...{ fullScreenBelowSm }}>
        <DialogTitle>Formulir</DialogTitle><DialogDescription>Isi formulir.</DialogDescription>
    </DialogContent></Dialog>;
}

it("applies the small screen layout only when opted in", () => {
    render(<Example fullScreenBelowSm />);
    for (const className of layoutClasses) expect(screen.getByRole("dialog").classList.contains(className)).toBe(true);
});

it("keeps the default dialog centered", () => {
    render(<Example />);
    for (const className of layoutClasses) expect(screen.getByRole("dialog").classList.contains(className)).toBe(false);
});

it("keeps confirmation dialogs centered", () => {
    render(<ConfirmDialog open title="Batalkan?" description="Konfirmasi pembatalan." onConfirm={() => {}} />);
    for (const className of layoutClasses) expect(screen.getByRole("dialog").classList.contains(className)).toBe(false);
});

// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import { Calendar } from "@/components/ui/calendar";
import { DatePickerForm } from "@/components/ui/form/date-picker";

// The exact strings of the `id` locale of react-day-picker (`react-day-picker/locale`).
const PREVIOUS = "Ke bulan sebelumnya";
const NEXT = "Ke bulan berikutnya";

function PickerHarness() {
    const form = useForm<{ date?: string }>({ defaultValues: { date: "2026-08-27" } });
    return <FormProvider {...form}><DatePickerForm name="date" control={form.control} label="Tanggal" /></FormProvider>;
}

describe("Calendar accessible labels (E3)", () => {
    it("names the previous and next month buttons in Indonesian", () => {
        render(<Calendar mode="single" defaultMonth={new Date(2026, 7, 1)} />);
        expect(screen.getByRole("button", { name: PREVIOUS })).toBeTruthy();
        expect(screen.getByRole("button", { name: NEXT })).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Go to/ })).toBeNull();
    });

    it("keeps the Indonesian names in the date picker popover and keeps the date text format", () => {
        render(<PickerHarness />);
        const trigger = screen.getByRole("button", { name: "Tanggal" });
        expect(trigger.textContent).toContain("27 Agustus 2026");
        fireEvent.click(trigger);
        expect(screen.getByRole("button", { name: PREVIOUS })).toBeTruthy();
        expect(screen.getByRole("button", { name: NEXT })).toBeTruthy();
    });
});

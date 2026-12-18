/** @vitest-environment jsdom */
import { describe, expect, test } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { MultiSelectForm } from "@/components/ui/form/multi.select";

const options = [{ value: "a", label: "Citra" }, { value: "b", label: "Dewi" }];

function Harness({ disabled = false }: { disabled?: boolean }) {
    const form = useForm<{ helpers: string[] }>({ defaultValues: { helpers: ["a", "b"] } });
    return <MultiSelectForm name="helpers" control={form.control} label="Pendamping" options={options} disabled={disabled} />;
}

describe("MultiSelectForm remove control", () => {
    test("is reachable by Tab, named 'Hapus <nama>', and Enter removes the item without opening the list", () => {
        render(<Harness />);
        const remove = screen.getByRole("button", { name: "Hapus Citra" });
        // Tab reaches an element with a tabindex of 0 or more.
        expect(remove.tabIndex).toBeGreaterThanOrEqual(0);
        remove.focus();
        expect(document.activeElement).toBe(remove);
        fireEvent.keyDown(remove, { key: "Enter" });
        expect(screen.queryByRole("button", { name: "Hapus Citra" })).toBeNull();
        expect(screen.getByRole("button", { name: "Hapus Dewi" })).toBeTruthy();
        expect(screen.getByRole("combobox", { name: /Pendamping/ }).getAttribute("aria-expanded")).toBe("false");
    });

    test("a disabled field is not reachable by Tab and Enter removes nothing", () => {
        render(<Harness disabled />);
        const remove = screen.getByRole("button", { name: "Hapus Citra" });
        expect(remove.tabIndex).toBe(-1);
        fireEvent.keyDown(remove, { key: "Enter" });
        expect(screen.getByRole("button", { name: "Hapus Citra" })).toBeTruthy();
    });
});

/** @vitest-environment jsdom */
import { describe, expect, test } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { MultiSelectForm } from "@/components/ui/form/multi.select";

const options = [{ value: "a", label: "Citra" }, { value: "b", label: "Dewi" }];

function Harness({ disabled = false, isLoading = false, initial = ["a", "b"] }: { disabled?: boolean; isLoading?: boolean; initial?: string[] }) {
    const form = useForm<{ helpers: string[] }>({ defaultValues: { helpers: initial } });
    return <MultiSelectForm name="helpers" control={form.control} label="Pendamping" options={options}
        disabled={disabled} isLoading={isLoading} placeholder="Pilih pendamping" />;
}

describe("MultiSelectForm remove control", () => {
    test("the trigger holds no element with role button: no nested interactive control", () => {
        render(<Harness />);
        const trigger = screen.getByRole("combobox", { name: /Pendamping/ });
        expect(within(trigger).queryAllByRole("button")).toHaveLength(0);
        expect(trigger.querySelector("[role='button'], button")).toBeNull();
    });

    test("the trigger shows '<N> dipilih', or the placeholder when nothing is selected", () => {
        const { unmount } = render(<Harness />);
        expect(screen.getByRole("combobox", { name: /Pendamping/ }).textContent).toContain("2 dipilih");
        unmount();
        render(<Harness initial={[]} />);
        expect(screen.getByRole("combobox", { name: /Pendamping/ }).textContent).toContain("Pilih pendamping");
    });

    test("each selected item has a real button 'Hapus <nama>' outside the trigger", () => {
        render(<Harness />);
        const trigger = screen.getByRole("combobox", { name: /Pendamping/ });
        for (const name of ["Hapus Citra", "Hapus Dewi"]) {
            const remove = screen.getByRole("button", { name });
            expect(remove.tagName).toBe("BUTTON");
            expect(trigger.contains(remove)).toBe(false);
        }
    });

    test("each remove button is a keyboard stop: a native type=button takes focus, so Enter and Space press it without a form submit", () => {
        render(<Harness />);
        const remove = screen.getByRole("button", { name: "Hapus Citra" }) as HTMLButtonElement;
        expect(remove.type).toBe("button");
        expect(remove.tabIndex).toBe(0);
        remove.focus();
        expect(document.activeElement).toBe(remove);
    });

    test("a click removes only that item and does not open the list", () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole("button", { name: "Hapus Citra" }));
        expect(screen.queryByRole("button", { name: "Hapus Citra" })).toBeNull();
        expect(screen.getByRole("button", { name: "Hapus Dewi" })).toBeTruthy();
        const trigger = screen.getByRole("combobox", { name: /Pendamping/ });
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(trigger.textContent).toContain("1 dipilih");
    });

    test("a disabled field disables the remove buttons and removes nothing", () => {
        render(<Harness disabled />);
        const remove = screen.getByRole("button", { name: "Hapus Citra" }) as HTMLButtonElement;
        expect(remove.disabled).toBe(true);
        fireEvent.click(remove);
        expect(screen.getByRole("button", { name: "Hapus Citra" })).toBeTruthy();
    });

    test("a loading field keeps its items: the remove buttons are disabled", () => {
        render(<Harness isLoading />);
        for (const name of ["Hapus Citra", "Hapus Dewi"]) {
            const remove = screen.getByRole("button", { name }) as HTMLButtonElement;
            expect(remove.disabled).toBe(true);
            fireEvent.click(remove);
        }
        expect(screen.getByRole("button", { name: "Hapus Citra" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Hapus Dewi" })).toBeTruthy();
    });
});

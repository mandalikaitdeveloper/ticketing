// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { FormProvider, useForm } from "react-hook-form";
import { SelectFilter, SelectForm, type Option } from "@/components/ui/form/select";

// QA r2: a SelectForm without search was not keyboard operable. The list had no input, focus stayed on the popover
// content, and ArrowDown and Enter did nothing. These tests send keys to the element that has focus, so they fail when
// focus is not inside the list. A browser turns Enter or Space on a button into a click: the open step is a click on the
// trigger. (`@testing-library/user-event` is not a dependency of the app.)
const options: Option[] = [
    { value: "net", label: "Jaringan" },
    { value: "app", label: "Aplikasi" },
    { value: "dev", label: "Perangkat Kerja" },
];

function FormHarness() {
    const form = useForm<{ category: string }>({ defaultValues: { category: "" } });
    return (
        <FormProvider {...form}>
            <SelectForm name="category" control={form.control} label="Kategori" options={options} placeholder="Pilih kategori" />
        </FormProvider>
    );
}

function FilterHarness() {
    const [value, setValue] = useState<string | number | null>(null);
    return <SelectFilter value={value} onChange={setValue} options={options} placeholder="Semua kategori" aria-label="Kategori" />;
}

beforeAll(() => {
    // cmdk scrolls the active option into view; jsdom has no scrollIntoView or ResizeObserver.
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

/** A key goes to the element that has focus, as in a browser. */
const press = (key: string) => fireEvent.keyDown((document.activeElement as HTMLElement | null) ?? document.body, { key });
// The popover content itself can hold focus (that was the defect): the focus must be on a control inside the list.
const focusedInList = () => {
    const active = document.activeElement;
    return active instanceof HTMLInputElement && active.closest("[data-slot=popover-content]") !== null;
};
const trigger = () => screen.getByRole("combobox", { name: /Kategori|Pilih kategori|Semua kategori/ });

/** Name by `aria-labelledby` first, then `aria-label`, as the accessible name computation does. */
function accessibleName(element: HTMLElement): string {
    const ids = element.getAttribute("aria-labelledby");
    if (ids) {
        return ids.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim();
    }
    return element.getAttribute("aria-label") ?? "";
}

function open() {
    const button = trigger();
    button.focus();
    fireEvent.click(button);
    return button;
}

describe.each([
    ["SelectForm without search", FormHarness, "Pilih kategori"],
    ["SelectFilter without search", FilterHarness, "Semua kategori"],
])("%s is operable by keyboard", (_name, Harness, placeholder) => {
    test("focus moves into the list when it opens", async () => {
        render(<Harness />);
        open();
        await waitFor(() => expect(focusedInList()).toBe(true));
    });

    // cmdk names its input by `aria-labelledby` to the label of the Command, which wins over `aria-label`. An empty
    // Command label gave the focused input no name, and the list kept the English name "Suggestions".
    test("the focused input and the list have an Indonesian accessible name", async () => {
        render(<Harness />);
        open();
        await waitFor(() => expect(focusedInList()).toBe(true));
        const input = document.activeElement as HTMLElement;
        expect(accessibleName(input)).toBe("Kategori");
        expect(screen.getByRole("listbox").getAttribute("aria-label")).toBe("Kategori");
        expect(screen.getByRole("listbox").getAttribute("aria-label")).not.toBe("Suggestions");
    });

    test("ArrowDown moves to the next option and Enter selects it, closes the list, and returns focus to the trigger", async () => {
        render(<Harness />);
        const button = open();
        await waitFor(() => expect(focusedInList()).toBe(true));
        press("ArrowDown");
        press("Enter");
        await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
        expect(button.textContent).toContain("Aplikasi");
        await waitFor(() => expect(document.activeElement).toBe(button));
    });

    test("Enter with no arrow key selects the first option", async () => {
        render(<Harness />);
        const button = open();
        await waitFor(() => expect(focusedInList()).toBe(true));
        press("Enter");
        await waitFor(() => expect(button.textContent).toContain("Jaringan"));
    });

    test("Space selects the active option", async () => {
        render(<Harness />);
        const button = open();
        await waitFor(() => expect(focusedInList()).toBe(true));
        press("ArrowDown");
        press(" ");
        await waitFor(() => expect(button.textContent).toContain("Aplikasi"));
    });

    test("End moves to the last option and Home to the first", async () => {
        render(<Harness />);
        const button = open();
        await waitFor(() => expect(focusedInList()).toBe(true));
        press("End");
        press("Enter");
        await waitFor(() => expect(button.textContent).toContain("Perangkat Kerja"));
        fireEvent.click(button);
        await waitFor(() => expect(focusedInList()).toBe(true));
        press("Home");
        press("Enter");
        await waitFor(() => expect(button.textContent).toContain("Jaringan"));
    });

    test("Escape closes the list, keeps the value, and returns focus to the trigger", async () => {
        render(<Harness />);
        const button = open();
        await waitFor(() => expect(focusedInList()).toBe(true));
        press("Escape");
        await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
        expect(button.textContent).toContain(placeholder);
        await waitFor(() => expect(document.activeElement).toBe(button));
    });
});

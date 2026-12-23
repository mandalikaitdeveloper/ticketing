/** @vitest-environment jsdom */
import { describe, expect, test } from "vitest";
import { render } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { Form } from "@/components/ui/form/main";
import { InputForm } from "@/components/ui/form/input";

function Harness({ noValidate }: { noValidate?: boolean }) {
    const methods = useForm();
    return (
        <Form methods={methods} noValidate={noValidate}>
            <InputForm name="name" label="Nama kategori" />
            <button type="submit">Simpan</button>
        </Form>
    );
}

describe("Form wrapper", () => {
    test("renders noValidate on the form when asked", () => {
        const { container } = render(<Harness noValidate />);
        expect(container.querySelector("form")?.noValidate).toBe(true);
    });

    test("does not render noValidate by default", () => {
        const { container } = render(<Harness />);
        expect(container.querySelector("form")?.noValidate).toBe(false);
    });
    test("renders a sentence-case label without tracking overrides", () => {
        const { container } = render(<Harness />);
        const label = container.querySelector("label");
        expect(label?.className).not.toMatch(/uppercase|tracking-/);
        expect(label?.textContent).toContain("Nama kategori");
    });
});

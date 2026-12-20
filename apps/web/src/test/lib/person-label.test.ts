import { describe, expect, test } from "vitest";
import { personLabels } from "@/lib/person-label";

const people = (...rows: [string, string, string][]) => rows.map(([id, name, email]) => ({ id, name, email }));

describe("personLabels", () => {
    test("a unique name keeps the name only", () => {
        const labels = personLabels(people(["a", "Staf Satu", "staf1@x"], ["b", "Staf Dua", "staf2@x"]));
        expect(labels.get("a")).toBe("Staf Satu");
        expect(labels.get("b")).toBe("Staf Dua");
    });

    test("two persons with one name get the email in the label", () => {
        const labels = personLabels(people(["a", "Staf Satu", "staf1@x"], ["b", "Staf Satu", "staf2@x"], ["c", "Staf Tiga", "staf3@x"]));
        expect(labels.get("a")).toBe("Staf Satu · staf1@x");
        expect(labels.get("b")).toBe("Staf Satu · staf2@x");
        expect(labels.get("c")).toBe("Staf Tiga");
    });

    test("the name compare ignores case and surrounding spaces", () => {
        const labels = personLabels(people(["a", "Staf Satu", "staf1@x"], ["b", "  staf satu ", "staf2@x"]));
        expect(labels.get("a")).toBe("Staf Satu · staf1@x");
        expect(labels.get("b")).toBe("staf satu · staf2@x");
    });

    test("an empty list gives an empty map", () => {
        expect(personLabels([]).size).toBe(0);
    });
});

test("distinguishes namesakes by their assignment hints, ignoring case and surrounding spaces", () => {
    const labels = personLabels([
        { id: "1", name: " Dwi ", staff_hint: "Analis" },
        { id: "2", name: "dwi", staff_hint: "Teknisi · Cabang Utara" },
        { id: "3", name: "Ayu", email: "ayu@example.test" },
    ]);
    expect([...labels.values()]).toEqual(["Dwi · Analis", "dwi · Teknisi · Cabang Utara", "Ayu"]);
});

test("keeps the directory email for namesakes when available", () => {
    const labels = personLabels([
        { id: "1", name: "Dwi", email: "a@example.test" },
        { id: "2", name: "Dwi", email: "b@example.test" },
    ]);
    expect([...labels.values()]).toEqual(["Dwi · a@example.test", "Dwi · b@example.test"]);
});

test.each([undefined, "Teknisi"])("keeps identical or missing hints distinguishable (%s)", (staff_hint) => {
    const labels = personLabels([
        { id: "12345678-0000", name: "Dwi", staff_hint },
        { id: "87654321-0000", name: "Dwi", staff_hint },
    ]);
    expect([...labels.values()]).toEqual([expect.stringContaining("ID 12345678"), expect.stringContaining("ID 87654321")]);
});

test("does not collapse identical names and hints when the IDs start with the same digits", () => {
    const labels = personLabels(["a", "b"].map((suffix) => ({
        id: `12345678-0000-4000-8000-00000000000${suffix}`, name: "Dwi", staff_hint: "Teknisi · Utara",
    })));
    expect(new Set(labels.values()).size).toBe(2);
    for (const label of labels.values()) expect(label).toContain("Dwi · Teknisi · Utara");
});

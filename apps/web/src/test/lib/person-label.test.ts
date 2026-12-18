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

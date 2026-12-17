import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import { hasUnsavedFormTextAtom } from "@/lib/unsaved-form";

describe("unsaved form flag", () => {
    it("starts empty for each session and contains only a boolean", () => {
        const session = createStore();
        expect(session.get(hasUnsavedFormTextAtom)).toBe(false);
        session.set(hasUnsavedFormTextAtom, true);
        expect(session.get(hasUnsavedFormTextAtom)).toBe(true);
        expect(createStore().get(hasUnsavedFormTextAtom)).toBe(false);
    });
});

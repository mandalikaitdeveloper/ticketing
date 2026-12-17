import { zodResolver } from "@hookform/resolvers/zod";
import type { FieldErrors, FieldValues } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { RequestTargetDefaultSchema } from "@ticketing/shared/ticket/target-default/target-default.schema";
import { ApiClientError } from "@/lib/api";
import { handleApiFormError } from "@/lib/utils/error";

// BR24 and AC72 to AC74 (docs/modules/ticket/assignment/README.md): the order high <= medium <= low, equal values pass.
const HIGH_OVER_MEDIUM = "Jam prioritas tinggi tidak boleh lebih besar dari prioritas sedang";
const MEDIUM_OVER_LOW = "Jam prioritas sedang tidak boleh lebih besar dari prioritas rendah";

async function resolve(high_hours: number, medium_hours: number, low_hours: number): Promise<FieldErrors<FieldValues>> {
    const resolver = zodResolver(RequestTargetDefaultSchema);
    const result = await resolver({ high_hours, medium_hours, low_hours } as never, undefined, {
        criteriaMode: "firstError", fields: {}, shouldUseNativeValidation: false,
    });
    return result.errors as FieldErrors<FieldValues>;
}

describe("the form resolver of the shared schema (client side)", () => {
    it("AC72: a broken order twice puts one message on high_hours and one on medium_hours", async () => {
        const errors = await resolve(100, 48, 24);
        expect(errors.high_hours?.message).toBe(HIGH_OVER_MEDIUM);
        expect(errors.medium_hours?.message).toBe(MEDIUM_OVER_LOW);
        expect(errors.low_hours).toBeUndefined();
    });

    it("AC73: high over medium names high_hours only", async () => {
        const errors = await resolve(30, 24, 48);
        expect(Object.keys(errors)).toEqual(["high_hours"]);
        expect(errors.high_hours?.message).toBe(HIGH_OVER_MEDIUM);
    });

    it("AC73: medium over low names medium_hours only", async () => {
        const errors = await resolve(8, 60, 48);
        expect(Object.keys(errors)).toEqual(["medium_hours"]);
        expect(errors.medium_hours?.message).toBe(MEDIUM_OVER_LOW);
    });

    it.each([[24, 24, 24], [6, 24, 720], [8, 24, 48]])("AC74 and AC75: %i, %i, %i has no error", async (high, medium, low) => {
        expect(await resolve(high, medium, low)).toEqual({});
    });
});

describe("a server 422 of the same rule (field mapping)", () => {
    const body = (...details: Array<{ path: string[] | string; message: string }>) => ({ success: false, code: "VALIDATION_ERROR", details });

    it("maps each detail onto its own field, with the server text", () => {
        const setError = vi.fn();
        const error = new ApiClientError(422, "Unprocessable", body(
            { path: ["high_hours"], message: HIGH_OVER_MEDIUM },
            { path: ["medium_hours"], message: MEDIUM_OVER_LOW },
        ));
        expect(handleApiFormError(error, setError)).toBe(true);
        expect(setError.mock.calls).toEqual([
            ["high_hours", { type: "server", message: HIGH_OVER_MEDIUM }],
            ["medium_hours", { type: "server", message: MEDIUM_OVER_LOW }],
        ]);
    });

    it("maps a path that is a plain string too", () => {
        const setError = vi.fn();
        handleApiFormError(new ApiClientError(422, "Unprocessable", body({ path: "medium_hours", message: MEDIUM_OVER_LOW })), setError);
        expect(setError).toHaveBeenCalledExactlyOnceWith("medium_hours", { type: "server", message: MEDIUM_OVER_LOW });
    });
});

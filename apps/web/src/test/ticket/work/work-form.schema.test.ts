import { describe, expect, it } from "vitest";
import {
    CloseNoResponseFieldsSchema, ReopenFieldsSchema, RequestInfoFieldsSchema, ResolveFieldsSchema,
} from "@/features/ticket/work/work-form.schema";

const TEXT_ACTIONS = [
    ["request info", RequestInfoFieldsSchema, "Pertanyaan"],
    ["resolve", ResolveFieldsSchema, "Solusi"],
    ["reopen", ReopenFieldsSchema, "Penjelasan"],
] as const;

describe("work form schemas (derived from the shared request schemas, FF02)", () => {
    describe.each(TEXT_ACTIONS)("%s", (_name, schema, word) => {
        it("trims the text and accepts 1 and 2000 characters (AC16, AC17, AC22)", () => {
            expect(schema.parse({ body: "  Versi Windows?  " })).toEqual({ body: "Versi Windows?" });
            expect(schema.safeParse({ body: "a" }).success).toBe(true);
            expect(schema.safeParse({ body: "a".repeat(2000) }).success).toBe(true);
        });

        it(`names the field ${word} in every message, never the reply label (QA r4)`, () => {
            expect(schema.safeParse({ body: "   " }).error?.issues[0]?.message).toBe(`${word} wajib diisi`);
            expect(schema.safeParse({ body: "a".repeat(2001) }).error?.issues[0]?.message).toBe(`${word} maksimal 2000 karakter`);
            expect(schema.safeParse({ body: "a\u0001b" }).error?.issues[0]?.message).toMatch(new RegExp(`^${word} tidak boleh memuat karakter kontrol`));
        });
    });

    it("takes only the reason for the close without response, 1 to 1000 characters (AC23)", () => {
        expect(CloseNoResponseFieldsSchema.parse({ reason: " Tidak menjawab " })).toEqual({ reason: "Tidak menjawab" });
        expect(CloseNoResponseFieldsSchema.safeParse({ reason: "a".repeat(1000) }).success).toBe(true);
        expect(CloseNoResponseFieldsSchema.safeParse({ reason: "  " }).error?.issues[0]?.message).toBe("Alasan wajib diisi");
        expect(CloseNoResponseFieldsSchema.safeParse({ reason: "a".repeat(1001) }).error?.issues[0]?.message)
            .toBe("Alasan maksimal 1000 karakter");
    });
});

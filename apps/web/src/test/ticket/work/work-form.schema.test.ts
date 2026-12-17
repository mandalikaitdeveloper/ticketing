import { describe, expect, it } from "vitest";
import { CloseNoResponseFieldsSchema, TextActionFieldsSchema } from "@/features/ticket/work/work-form.schema";

describe("work form schemas (derived from the shared request schemas, FF02)", () => {
    it("trims the text and accepts 1 and 2000 characters (AC16, AC17, AC22)", () => {
        expect(TextActionFieldsSchema.parse({ body: "  Versi Windows?  " })).toEqual({ body: "Versi Windows?" });
        expect(TextActionFieldsSchema.safeParse({ body: "a" }).success).toBe(true);
        expect(TextActionFieldsSchema.safeParse({ body: "a".repeat(2000) }).success).toBe(true);
    });

    it("refuses a blank text and a text over 2000 characters with the shared message (AC17, AC22)", () => {
        expect(TextActionFieldsSchema.safeParse({ body: "   " }).error?.issues[0]?.message).toBe("Isi balasan wajib diisi");
        expect(TextActionFieldsSchema.safeParse({ body: "a".repeat(2001) }).error?.issues[0]?.message)
            .toBe("Isi balasan maksimal 2000 karakter");
    });

    it("takes only the reason for the close without response, 1 to 1000 characters (AC23)", () => {
        expect(CloseNoResponseFieldsSchema.parse({ reason: " Tidak menjawab " })).toEqual({ reason: "Tidak menjawab" });
        expect(CloseNoResponseFieldsSchema.safeParse({ reason: "a".repeat(1000) }).success).toBe(true);
        expect(CloseNoResponseFieldsSchema.safeParse({ reason: "  " }).error?.issues[0]?.message).toBe("Alasan wajib diisi");
        expect(CloseNoResponseFieldsSchema.safeParse({ reason: "a".repeat(1001) }).error?.issues[0]?.message)
            .toBe("Alasan maksimal 1000 karakter");
    });
});

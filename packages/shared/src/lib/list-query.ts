import { z } from "zod";
import { zQueryNumber } from "./boundary.js";

// Field builders that every strict list query of the ERP read contracts shares.

// The object-level message of a query or param schema. `invalid_type` here is the whole input, not a field.
export const rejectUnknownKey = (issue: { code: string }): string | undefined => {
  if (issue.code === "unrecognized_keys") return "Parameter tidak dikenal";
  if (issue.code === "invalid_type") return "Parameter tidak valid";
  return undefined;
};

// The object-level message of a request body schema (a JSON body can hold any value at the root).
export const rejectUnknownField = (issue: { code: string }): string | undefined => {
  if (issue.code === "unrecognized_keys") return "Field tidak dikenal";
  if (issue.code === "invalid_type") return "Isi permintaan tidak valid";
  return undefined;
};

// The search text of a list query. A repeated query key reaches the schema as an array, so the type needs its own message.
export const querySearch = z.string({ message: "Pencarian harus berupa teks" }).trim().max(100, "Pencarian maksimal 100 karakter");

// The page and the page size of every list query.
export const queryPage = zQueryNumber.pipe(
  z.number().int("Halaman harus bilangan bulat").min(1, "Halaman minimal 1"),
);
export const queryTake = (max: number) => zQueryNumber.pipe(
  z.number().int("Jumlah data harus bilangan bulat").min(1, "Jumlah data minimal 1").max(max, `Jumlah data maksimal ${max}`),
);

// zQueryNumber reports a non-numeric value as "Invalid input". This wrapper maps its failure
// to a field-specific Indonesian message. zQueryNumber still does all parsing.
export const numberInput = (message: string) =>
  z.unknown().transform((value, ctx) => {
    const parsed = zQueryNumber.safeParse(value);
    if (parsed.success) return parsed.data;
    ctx.addIssue({ code: "custom", message });
    return z.NEVER;
  });

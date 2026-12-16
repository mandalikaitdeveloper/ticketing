import { z } from "zod";
import { zQueryNumber } from "./boundary.js";

// Field builders that every strict list query of the ERP read contracts shares.

export const rejectUnknownKey = (issue: { code: string }): string | undefined =>
  issue.code === "unrecognized_keys" ? "Parameter tidak dikenal" : undefined;

// zQueryNumber reports a non-numeric value as "Invalid input". This wrapper maps its failure
// to a field-specific Indonesian message. zQueryNumber still does all parsing.
export const numberInput = (message: string) =>
  z.unknown().transform((value, ctx) => {
    const parsed = zQueryNumber.safeParse(value);
    if (parsed.success) return parsed.data;
    ctx.addIssue({ code: "custom", message });
    return z.NEVER;
  });

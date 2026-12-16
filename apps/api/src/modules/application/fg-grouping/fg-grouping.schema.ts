import { z } from "zod";
import { ResponseFgGroupingItemSchema } from "@ticketing/shared/fg-grouping/fg-grouping.schema";

export * from "@ticketing/shared/fg-grouping/fg-grouping.schema";

// Internal schema of the ERP forecast-group read. It is not part of the DRP wire contract: the service
// validates the upstream body with it, then maps it to the shared list schema. The shared item schema is
// strict, so a field that ERP adds (for example an issuance figure) fails the read instead of passing (BR5, AC7).
const UPSTREAM_PAGE_MAX = 100;
const INT32_MAX = 2147483647;

// Strict like the data object: ERP sends exactly { status, data } (API10).
export const UpstreamFgGroupingResponseSchema = z.strictObject({
  status: z.literal("success"),
  data: z.strictObject({
    items: z.array(ResponseFgGroupingItemSchema).max(UPSTREAM_PAGE_MAX),
    total: z.number().int().min(0).max(INT32_MAX),
    page: z.number().int().min(1).max(INT32_MAX),
    take: z.number().int().min(1).max(UPSTREAM_PAGE_MAX),
  }),
});
export type UpstreamFgGroupingResponseDTO = z.input<typeof UpstreamFgGroupingResponseSchema>;

import { z } from "zod";
import { ResponseOutletDetailSchema, ResponseOutletSchema } from "@ticketing/shared/outlet/outlet.schema";

export * from "@ticketing/shared/outlet/outlet.schema";

// Internal schemas of the two ERP outlet reads. They are not part of the DRP wire contract:
// the service validates one upstream body with them, then maps it to the shared list and detail schemas.
// The shared row and detail schemas are strict and cap the suppliers at OUTLET_SUPPLIERS_MAX, so a field
// that ERP adds (for example `updated_by`) or a longer supplier list fails the read instead of passing silently (BR12).
const UPSTREAM_PAGE_MAX = 500;
const INT32_MAX = 2147483647;

export const UpstreamOutletListResponseSchema = z.object({
  status: z.literal("success"),
  data: z.strictObject({
    items: z.array(ResponseOutletSchema).max(UPSTREAM_PAGE_MAX),
    total: z.number().int().min(0).max(INT32_MAX),
    page: z.number().int().min(1).max(INT32_MAX),
    take: z.number().int().min(1).max(UPSTREAM_PAGE_MAX),
  }),
});
export type UpstreamOutletListResponseDTO = z.input<typeof UpstreamOutletListResponseSchema>;

export const UpstreamOutletDetailResponseSchema = z.object({
  status: z.literal("success"),
  data: ResponseOutletDetailSchema,
});
export type UpstreamOutletDetailResponseDTO = z.input<typeof UpstreamOutletDetailResponseSchema>;

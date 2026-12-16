import { z } from "zod";
import {
  ResponseWarehouseDetailSchema,
  ResponseWarehouseSchema,
} from "@ticketing/shared/warehouse/warehouse.schema";

export * from "@ticketing/shared/warehouse/warehouse.schema";

// Internal schemas of the two ERP warehouse reads. They are not part of the DRP wire contract:
// the service validates one upstream body with them, then maps it to the shared list and detail schemas.
// The shared row and detail schemas are strict, so a field that ERP adds (for example `updated_by`)
// fails the read instead of passing silently (BR11).
const UPSTREAM_PAGE_MAX = 500;
const INT32_MAX = 2147483647;

export const UpstreamWarehouseListResponseSchema = z.object({
  status: z.literal("success"),
  data: z.strictObject({
    items: z.array(ResponseWarehouseSchema).max(UPSTREAM_PAGE_MAX),
    total: z.number().int().min(0).max(INT32_MAX),
    page: z.number().int().min(1).max(INT32_MAX),
    take: z.number().int().min(1).max(UPSTREAM_PAGE_MAX),
  }),
});
export type UpstreamWarehouseListResponseDTO = z.input<typeof UpstreamWarehouseListResponseSchema>;

export const UpstreamWarehouseDetailResponseSchema = z.object({
  status: z.literal("success"),
  data: ResponseWarehouseDetailSchema,
});
export type UpstreamWarehouseDetailResponseDTO = z.input<typeof UpstreamWarehouseDetailResponseSchema>;

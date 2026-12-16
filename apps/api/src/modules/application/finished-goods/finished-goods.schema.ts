import { z } from "zod";
import { ResponseFinishedGoodsFilterOptionsSchema } from "@ticketing/shared/finished-goods/finished-goods.schema";

export * from "@ticketing/shared/finished-goods/finished-goods.schema";

// Internal schemas of the ERP page and filter option reads. They are not part of the DRP wire contract:
// the service validates one upstream body with them, then maps it to the shared list and option schemas.
// The row and the data object are strict, so a field that ERP adds fails the read instead of passing silently.
const UPSTREAM_TEXT_MAX = 1000;
const UPSTREAM_PAGE_MAX = 500;
const INT32_MAX = 2147483647;
const upstreamText = z.string().max(UPSTREAM_TEXT_MAX);

const UpstreamFinishedGoodRowSchema = z.strictObject({
  slug: upstreamText.min(1),
  code: upstreamText,
  name: upstreamText,
  size: z.number().nullable(),
  unit: upstreamText.nullable(),
  gender: upstreamText.min(1),
  is_others: z.boolean(),
  status: upstreamText.min(1),
  category: upstreamText.nullable(),
  // The ERP page read returns live rows only. A deleted row is a malformed body, never a row to filter out.
  deleted_at: z.null(),
});

export const UpstreamFinishedGoodsListResponseSchema = z.object({
  status: z.literal("success"),
  data: z.strictObject({
    items: z.array(UpstreamFinishedGoodRowSchema).max(UPSTREAM_PAGE_MAX),
    total: z.number().int().min(0).max(INT32_MAX),
    page: z.number().int().min(1).max(INT32_MAX),
    take: z.number().int().min(1).max(UPSTREAM_PAGE_MAX),
  }),
});
export type UpstreamFinishedGoodsListResponseDTO = z.input<typeof UpstreamFinishedGoodsListResponseSchema>;

export const UpstreamFinishedGoodsFilterOptionsResponseSchema = z.object({
  status: z.literal("success"),
  data: ResponseFinishedGoodsFilterOptionsSchema,
});
export type UpstreamFinishedGoodsFilterOptionsResponseDTO = z.input<typeof UpstreamFinishedGoodsFilterOptionsResponseSchema>;

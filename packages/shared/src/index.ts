import { z } from "zod";
import { queryPage, queryTake } from "./lib/list-query.js";

/** UUID path param, e.g. GET /resource/:id */
export const idParamSchema = z.object({
  id: z.guid({ message: "ID tidak valid" }),
});
export type IdParam = z.infer<typeof idParamSchema>;

/** Standard pagination query with coercion + defaults. */
export const paginationQuerySchema = z.object({
  page: queryPage.default(1),
  pageSize: queryTake(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export * from "./enums.js";
export * from "./http.js";
export * from "./types.js";

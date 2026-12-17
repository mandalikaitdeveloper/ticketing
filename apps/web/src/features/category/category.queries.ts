import { queryOptions } from "@tanstack/react-query";
import * as service from "./category.service";

export const CATEGORY_KEY = "category";
export const CATEGORY_STALE_TIME = 30_000;

// Key of the S2 options read (`GET /tickets/categories`, `features/ticket/ticket.queries.ts` on feature/ticket-fe-takeover).
// Replace it with the import of that key once the ticket feature is on this branch (N13).
export const TICKET_CATEGORY_OPTIONS_KEY = ["ticket", "categories"] as const;

export const categoryQueries = {
    list: () => queryOptions({ queryKey: [CATEGORY_KEY, "list"], queryFn: service.list, staleTime: CATEGORY_STALE_TIME }),
};

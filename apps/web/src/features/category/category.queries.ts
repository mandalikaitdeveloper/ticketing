import { queryOptions } from "@tanstack/react-query";
import * as service from "./category.service";

export const CATEGORY_KEY = "category";
export const CATEGORY_STALE_TIME = 30_000;

export const categoryQueries = {
    list: () => queryOptions({ queryKey: [CATEGORY_KEY, "list"], queryFn: service.list, staleTime: CATEGORY_STALE_TIME }),
};

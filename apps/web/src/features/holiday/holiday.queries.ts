import { queryOptions } from "@tanstack/react-query";
import type { QueryHolidayListDTO } from "@ticketing/shared/holiday/holiday.schema";
import * as service from "./holiday.service";

export const HOLIDAY_KEY = "holiday";
export const HOLIDAY_STALE_TIME = 30_000;

export const holidayQueries = {
    list: (params: QueryHolidayListDTO) =>
        queryOptions({
            queryKey: [HOLIDAY_KEY, "list", params],
            queryFn: () => service.list(params),
            staleTime: HOLIDAY_STALE_TIME,
        }),
};

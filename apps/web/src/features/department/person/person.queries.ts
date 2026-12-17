import { queryOptions, skipToken } from "@tanstack/react-query";
import * as service from "./person.service";

export const STAFF_OPTIONS_KEY = ["person", "it-staff"] as const;

export const personQueries = {
    staff: (active: boolean) => queryOptions({
        queryKey: STAFF_OPTIONS_KEY,
        queryFn: active ? () => service.list({ it_staff: true, take: 100 }) : skipToken,
        staleTime: 30_000,
    }),
};

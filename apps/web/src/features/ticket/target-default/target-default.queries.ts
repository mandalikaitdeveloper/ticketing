import { queryOptions } from "@tanstack/react-query";
import * as service from "./target-default.service";

export const targetDefaultQueries = {
    detail: () => queryOptions({ queryKey: ["target-default"], queryFn: service.read, staleTime: 30_000 }),
};

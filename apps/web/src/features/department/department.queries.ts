import { queryOptions } from "@tanstack/react-query";
import type { QueryDepartmentDTO } from "@ticketing/shared/department/department.schema";
import * as service from "./department.service";

export const DEPARTMENT_KEY = "department";

export const departmentQueries = {
    list: (params: QueryDepartmentDTO) => queryOptions({
        queryKey: [DEPARTMENT_KEY, params],
        queryFn: () => service.list(params),
        staleTime: 30_000,
    }),
};

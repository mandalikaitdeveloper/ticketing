import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useSetAtom } from "jotai";
import { useDebouncedUrlInput } from "@/shared/hooks";
import { notificationAtom } from "@/shared/store";
import type { ApiClientError } from "@/lib/api";
import { normalizeSearchInput } from "@/lib/list-page";
import { searchOrDefaults } from "@/lib/route-input";
import {
    QueryDepartmentSchema,
    type QueryDepartmentDTO, type RequestDepartmentDTO, type ResponseDepartmentDTO, type ResponseDepartmentListDTO,
} from "@ticketing/shared/department/department.schema";
import { DEPARTMENT_KEY, departmentQueries } from "./department.queries";
import * as service from "./department.service";

export function useDepartments(params: QueryDepartmentDTO) {
    return useQuery(departmentQueries.list(params));
}

export function useFormDepartment(slug: string) {
    const client = useQueryClient();
    const setNotification = useSetAtom(notificationAtom);

    return useMutation<ResponseDepartmentDTO, ApiClientError, RequestDepartmentDTO>({
        mutationFn: (body) => service.rename(slug, body),
        throwOnError: (error) => error.status === 403,
        onSuccess: (department) => {
            client.setQueriesData<ResponseDepartmentListDTO>({ queryKey: [DEPARTMENT_KEY] }, (list) => {
                if (!list?.items.some((item) => item.id === department.id)) return list;
                const search = list.query.search?.toLowerCase() ?? "";
                const matches = department.slug.toLowerCase().includes(search)
                    || department.display_name?.toLowerCase().includes(search);
                return matches
                    ? { ...list, items: list.items.map((item) => item.id === department.id ? department : item) }
                    : { ...list, items: list.items.filter((item) => item.id !== department.id), total: list.total - 1 };
            });
            void client.invalidateQueries({ queryKey: [DEPARTMENT_KEY], type: "all" });
            setNotification({ title: "Departemen", message: "Nama departemen disimpan" });
        },
    });
}

export function useDepartmentTableState() {
    const navigate = useNavigate({ from: "/department/" });
    const queryParams = searchOrDefaults(QueryDepartmentSchema, useSearch({ from: "/(application)/department/" }));
    const patch = useCallback((next: Partial<QueryDepartmentDTO>) =>
        navigate({ search: (prev) => ({ ...prev, ...next }) }), [navigate]);
    const commitSearch = useCallback((value: string) => {
        void patch({ search: normalizeSearchInput(value), page: 1 });
    }, [patch]);
    const { value: search, setValue: setSearch } = useDebouncedUrlInput(queryParams.search ?? "", commitSearch);

    return {
        search,
        setSearch,
        queryParams,
        setPage: (page: number) => patch({ page }),
        setPageSize: (take: number) => patch({ take, page: 1 }),
    };
}

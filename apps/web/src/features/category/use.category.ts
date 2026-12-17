import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { errorAtom, notificationAtom } from "@/shared/store";
import { apiErrorCode, type ApiClientError } from "@/lib/api";
import type {
    RequestCategoryCreateDTO, RequestCategoryUpdateDTO, ResponseCategoryItemDTO,
} from "@ticketing/shared/category/category.schema";
import * as categoryService from "./category.service";
import { CATEGORY_KEY, TICKET_CATEGORY_OPTIONS_KEY, categoryQueries } from "./category.queries";

const TITLE = "Kategori";
const NOT_FOUND_MESSAGE = "Kategori tidak ditemukan. Daftar dimuat ulang.";
const LAST_ACTIVE_MESSAGE = "Minimal satu kategori harus aktif.";
const LIMIT_MESSAGE = "Batas 100 kategori tercapai.";

export function useCategories() {
    const query = useQuery(categoryQueries.list());
    return { data: query.data, isLoading: query.isLoading, isFetching: query.isFetching, isError: query.isError, refetch: query.refetch };
}

// A change here also changes the options of the ticket forms (BR6, BR7).
function useInvalidateCategories() {
    const qc = useQueryClient();
    return useCallback(
        () => Promise.all([
            qc.invalidateQueries({ queryKey: [CATEGORY_KEY], type: "all" }),
            qc.invalidateQueries({ queryKey: [...TICKET_CATEGORY_OPTIONS_KEY], type: "all" }),
        ]),
        [qc],
    );
}

// Maps the server answers that the user must see as a toast. The caller handles the rest.
function useCategoryErrorToast() {
    const setError = useSetAtom(errorAtom);
    const invalidate = useInvalidateCategories();
    return (err: ApiClientError) => {
        const code = apiErrorCode(err);
        if (err.status === 404) {
            setError({ message: NOT_FOUND_MESSAGE });
            void invalidate();
        } else if (code === "CATEGORY_LAST_ACTIVE") {
            setError({ message: LAST_ACTIVE_MESSAGE });
        } else if (code === "CATEGORY_LIMIT_REACHED") {
            setError({ message: LIMIT_MESSAGE });
            void invalidate();
        }
    };
}

export function useFormCategory() {
    const setNotif = useSetAtom(notificationAtom);
    const invalidate = useInvalidateCategories();
    const onError = useCategoryErrorToast();

    const create = useMutation<ResponseCategoryItemDTO, ApiClientError, RequestCategoryCreateDTO>({
        mutationFn: (body) => categoryService.create(body),
        onSuccess: (item) => { setNotif({ title: TITLE, message: `Kategori ${item.name} ditambahkan` }); void invalidate(); },
        onError,
    });
    const update = useMutation<ResponseCategoryItemDTO, ApiClientError, { id: string; body: RequestCategoryUpdateDTO }>({
        mutationFn: ({ id, body }) => categoryService.update(id, body),
        onSuccess: () => { setNotif({ title: TITLE, message: "Perubahan disimpan" }); void invalidate(); },
        onError,
    });
    return { create, update };
}

export function useActionCategory() {
    const setNotif = useSetAtom(notificationAtom);
    const invalidate = useInvalidateCategories();
    const onError = useCategoryErrorToast();

    const deactivate = useMutation<ResponseCategoryItemDTO, ApiClientError, string>({
        mutationFn: (id) => categoryService.deactivate(id),
        onSuccess: (item) => { setNotif({ title: TITLE, message: `Kategori ${item.name} dinonaktifkan` }); void invalidate(); },
        onError,
    });
    const activate = useMutation<ResponseCategoryItemDTO, ApiClientError, string>({
        mutationFn: (id) => categoryService.activate(id),
        onSuccess: (item) => { setNotif({ title: TITLE, message: `Kategori ${item.name} diaktifkan` }); void invalidate(); },
        onError,
    });
    return { deactivate, activate };
}

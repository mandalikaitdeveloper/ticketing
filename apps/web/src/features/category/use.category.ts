import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useSetAtom } from "jotai";
import { errorAtom, notificationAtom } from "@/shared/store";
import { apiErrorCode, type ApiClientError } from "@/lib/api";
import { searchOrDefaults } from "@/lib/route-input";
import type {
    RequestCategoryCreateDTO, RequestCategoryUpdateDTO, ResponseCategoryItemDTO,
} from "@ticketing/shared/category/category.schema";
import { CategorySearchSchema, type CategorySearch, type CategoryStatusTab } from "./category.labels";
import * as categoryService from "./category.service";
import { ticketQueries } from "@/features/ticket/ticket.queries";
import { CATEGORY_KEY, categoryQueries } from "./category.queries";

const TITLE = "Kategori";
const NOT_FOUND_MESSAGE = "Kategori tidak ditemukan. Daftar dimuat ulang.";
const LAST_ACTIVE_MESSAGE = "Minimal satu kategori harus aktif.";
const LIMIT_MESSAGE = "Batas 100 kategori tercapai.";

export function useCategories() {
    const query = useQuery(categoryQueries.list());
    return { data: query.data, isLoading: query.isLoading, isFetching: query.isFetching, isError: query.isError, refetch: query.refetch };
}

const ROUTE_ID = "/(application)/category/";
const ROUTE_PATH = "/category/";

// The URL holds the tab (FD04). No status in the URL means the tab "Semua".
export function useCategoryTableState() {
    const navigate = useNavigate({ from: ROUTE_PATH });
    const search = searchOrDefaults(CategorySearchSchema, useSearch({ from: ROUTE_ID }));
    const setStatus = useCallback(
        (status: CategoryStatusTab) => navigate({ from: ROUTE_PATH, search: (prev: CategorySearch) => ({ ...prev, status }) }),
        [navigate],
    );
    return { status: search.status ?? "all", setStatus };
}

// A change here also changes the options of the ticket forms (BR6, BR7). The key has one
// source: the ticket query factory (FA03 allows a cross-feature queries import).
function useInvalidateCategories() {
    const qc = useQueryClient();
    return useCallback(
        () => Promise.all([
            qc.invalidateQueries({ queryKey: [CATEGORY_KEY], type: "all" }),
            qc.invalidateQueries({ queryKey: ticketQueries.categories().queryKey, type: "all" }),
        ]),
        [qc],
    );
}

// Maps the server answers that the user must see as a toast. The caller handles the rest.
function useCategoryErrorToast() {
    const setError = useSetAtom(errorAtom);
    const invalidate = useInvalidateCategories();
    return (err: ApiClientError): boolean => {
        const code = apiErrorCode(err);
        if (err.status === 404) {
            setError({ message: NOT_FOUND_MESSAGE });
            void invalidate();
        } else if (code === "CATEGORY_LAST_ACTIVE") {
            setError({ message: LAST_ACTIVE_MESSAGE });
        } else if (code === "CATEGORY_LIMIT_REACHED") {
            setError({ message: LIMIT_MESSAGE });
            void invalidate();
        } else {
            return false;
        }
        return true;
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
    // A save with no change sends no request but tells the user the same thing (ui.md → Ubah Kategori).
    const notifyUnchanged = useCallback(() => setNotif({ title: TITLE, message: "Perubahan disimpan" }), [setNotif]);
    return { create, update, notifyUnchanged };
}

export function useActionCategory() {
    const setNotif = useSetAtom(notificationAtom);
    const setError = useSetAtom(errorAtom);
    const invalidate = useInvalidateCategories();
    const toastKnownError = useCategoryErrorToast();
    // A row button has no field to show an error at, so any other failure gets a toast too.
    const onError = (err: ApiClientError) => {
        if (!toastKnownError(err)) setError({ message: err.message || "Terjadi kesalahan. Coba lagi." });
    };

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

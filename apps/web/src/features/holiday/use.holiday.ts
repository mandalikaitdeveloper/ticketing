import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useSetAtom } from "jotai";
import { errorAtom, notificationAtom } from "@/shared/store";
import type { ApiClientError } from "@/lib/api";
import { searchOrDefaults } from "@/lib/route-input";
import {
    QueryHolidayListSchema,
    type QueryHolidayListDTO, type RequestHolidayCreateDTO, type RequestHolidayRenameDTO,
    type ResponseHolidayCreateDTO, type ResponseHolidayDeleteDTO, type ResponseHolidayRenameDTO,
} from "@ticketing/shared/holiday/holiday.schema";
import * as holidayService from "./holiday.service";
import { HOLIDAY_KEY, holidayQueries } from "./holiday.queries";

const TITLE = "Hari Libur";
const NOT_FOUND_MESSAGE = "Hari libur tidak ditemukan. Daftar dimuat ulang.";

export function useHolidays(params: QueryHolidayListDTO) {
    const query = useQuery(holidayQueries.list(params));
    return { data: query.data, isLoading: query.isLoading, isFetching: query.isFetching, isError: query.isError, refetch: query.refetch };
}

const ROUTE_ID = "/(application)/holiday/";
const ROUTE_PATH = "/holiday/";

// The URL holds the year (FD04). No year in the URL: the query sends none and the server answers the current year.
export function useHolidayTableState() {
    const navigate = useNavigate({ from: ROUTE_PATH });
    const search = searchOrDefaults(QueryHolidayListSchema, useSearch({ from: ROUTE_ID }));
    const queryParams = useMemo<QueryHolidayListDTO>(() => (search.year === undefined ? {} : { year: search.year }), [search.year]);
    const setYear = useCallback(
        (year: number) => navigate({ from: ROUTE_PATH, search: (prev: QueryHolidayListDTO) => ({ ...prev, year }) }),
        [navigate],
    );
    return { queryParams, setYear };
}

function useInvalidateHolidays() {
    const qc = useQueryClient();
    return useCallback(() => qc.invalidateQueries({ queryKey: [HOLIDAY_KEY], type: "all" }), [qc]);
}

// A 404 means another admin removed the date: tell the user and reload the list.
function useNotFoundReload() {
    const setError = useSetAtom(errorAtom);
    const invalidate = useInvalidateHolidays();
    return (err: ApiClientError) => {
        if (err.status !== 404) return;
        setError({ message: NOT_FOUND_MESSAGE });
        void invalidate();
    };
}

export function useFormHoliday() {
    const setNotif = useSetAtom(notificationAtom);
    const invalidate = useInvalidateHolidays();
    const onNotFound = useNotFoundReload();

    const create = useMutation<ResponseHolidayCreateDTO, ApiClientError, RequestHolidayCreateDTO>({
        mutationFn: (body) => holidayService.create(body),
        onSuccess: (data) => { setNotif({ title: TITLE, message: `${data.items.length} hari libur ditambahkan` }); void invalidate(); },
    });
    const rename = useMutation<ResponseHolidayRenameDTO, ApiClientError, { date: string; body: RequestHolidayRenameDTO }>({
        mutationFn: ({ date, body }) => holidayService.rename(date, body),
        onSuccess: () => { setNotif({ title: TITLE, message: "Nama hari libur disimpan" }); void invalidate(); },
        onError: onNotFound,
    });
    return { create, rename };
}

export function useActionHoliday() {
    const setNotif = useSetAtom(notificationAtom);
    const setError = useSetAtom(errorAtom);
    const invalidate = useInvalidateHolidays();
    const onNotFound = useNotFoundReload();

    const remove = useMutation<ResponseHolidayDeleteDTO, ApiClientError, string>({
        mutationFn: (date) => holidayService.remove(date),
        onSuccess: () => { setNotif({ title: TITLE, message: "Hari libur dihapus" }); void invalidate(); },
        onError: (err) => {
            if (err.status === 404) return onNotFound(err);
            setError({ message: "Hari libur tidak dapat dihapus. Coba lagi." });
        },
    });
    return { remove };
}

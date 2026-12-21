import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useSetAtom } from "jotai";
import { usePermissions } from "@/features/auth/use.permissions";
import { STAFF_OPTIONS_KEY } from "@/features/department/person/person.queries";
import { useStaffOptions } from "@/features/department/person/use.person";
import { PERMISSIONS } from "@/shared/permissions";
import { IT_CALENDAR_KEY } from "@/features/it-calendar/it-calendar.queries";
import {
    QueryTicketSchema, type QueryTicketDTO, type QueryTicketChangeDTO, type RequestTicketCreateDTO,
    type RequestTicketEditDTO, type RequestTicketCancelDTO, type ResponseTicketCreateDTO, type ResponseTicketDTO,
    type QueryTicketAssignmentDTO, type QueryTicketTargetSuggestionInputDTO, type RequestTicketAssignDTO, type RequestTicketReassignDTO,
    type RequestTicketRejectDTO, type RequestTicketChangeTypeDTO, type RequestTicketChangePriorityDTO,
} from "@ticketing/shared/ticket/ticket.schema";
import { apiErrorCode, ApiClientError } from "@/lib/api";
import { normalizeSearchInput } from "@/lib/list-page";
import { searchOrDefaults } from "@/lib/route-input";
import { useDebouncedUrlInput } from "@/shared/hooks";
import { errorAtom, notificationAtom } from "@/shared/store";
import { ticketNumber, TYPE_CATEGORY_LOCKED_CODE } from "./ticket.labels";
import { invalidateTicketCounters } from "./summary/summary.queries";
import { TICKET_KEY, ticketQueries } from "./ticket.queries";
import * as service from "./ticket.service";

export const useTickets = (query: QueryTicketDTO) => useQuery(ticketQueries.list(query));
export const useTicket = (number: number) => useQuery(ticketQueries.detail(number));
export const useTicketChanges = (number: number, query: QueryTicketChangeDTO) => useQuery(ticketQueries.changes(number, query));
export const useTicketCategories = () => useQuery(ticketQueries.categories());
export const useTicketAssignments = (query: QueryTicketAssignmentDTO) => useQuery(ticketQueries.assignments(query));

export function useTicketStaffOptions(active: boolean) {
    const { has } = usePermissions();
    const canReadPeople = has(PERMISSIONS.ticketing.personRead);
    const canAssign = has(PERMISSIONS.ticketing.ticketAssign);
    const directory = useStaffOptions(active && canReadPeople);
    const assignees = useQuery(ticketQueries.assignees(active && canAssign && !canReadPeople));
    const staff = canReadPeople ? directory : assignees;
    // A forbidden picker is a local error. Only session expiry affects the whole page.
    if (active && staff.error instanceof ApiClientError && staff.error.status === 401) throw staff.error;
    return { staff, canListStaff: canReadPeople || canAssign };
}

/**
 * `startAt` is a timestamp string with an offset. Without it the server anchors the proposal at the request time.
 * That request must not join an older in-flight one: the older one carries an older server time (BR31).
 */
export function useTicketTargetSuggestion(number: number) {
    const client = useQueryClient();
    return async (priority: QueryTicketTargetSuggestionInputDTO["priority"], startAt?: string) => {
        const options = ticketQueries.targetSuggestion(number, startAt ? { priority, start_at: startAt } : { priority });
        if (!startAt) await client.cancelQueries({ queryKey: options.queryKey, exact: true });
        return client.query(options);
    };
}

export function useTicketMutationFeedback(title = "Tiket Saya") {
    const client = useQueryClient();
    const notify = useSetAtom(notificationAtom);
    const showError = useSetAtom(errorAtom);
    return {
        saved: (ticket: ResponseTicketDTO, message: string) => {
            client.setQueryData(ticketQueries.detail(ticket.number).queryKey, (previous) =>
                previous && previous.version > ticket.version ? previous : ticket);
            void client.invalidateQueries({ queryKey: [TICKET_KEY], type: "all" });
            void invalidateTicketCounters(client);
            notify({ title, message });
        },
        recover: (error: ApiClientError) => {
            if (error.status === 409) showError({ message: "Tiket sudah berubah. Data dimuat ulang." });
            if (error.status === 409 || error.status === 404) {
                void client.invalidateQueries({ queryKey: [TICKET_KEY], type: "all" });
                void invalidateTicketCounters(client);
            }
        },
    };
}

const forbidden = (error: ApiClientError) => error.status === 403;

function useActionTicketAssignment<Request>(
    number: number, mutate: (number: number, body: Request) => Promise<ResponseTicketDTO>, message: string,
) {
    const client = useQueryClient();
    const { saved, recover } = useTicketMutationFeedback("Penugasan Tiket");
    return useMutation<ResponseTicketDTO, ApiClientError, Request>({
        mutationFn: (body) => mutate(number, body),
        throwOnError: forbidden,
        onSuccess: (ticket) => {
            saved(ticket, message);
            void client.invalidateQueries({ queryKey: STAFF_OPTIONS_KEY, type: "all" });
            // A planned start or finish moves a calendar entry (ADR 0024).
            void client.invalidateQueries({ queryKey: [IT_CALENDAR_KEY, "entries"], type: "all" });
        },
        onError: recover,
    });
}

export const useFormTicketAssign = (number: number) =>
    useActionTicketAssignment<RequestTicketAssignDTO>(number, service.assign, `Tiket ${ticketNumber(number)} ditugaskan`);
export const useFormTicketReassign = (number: number) =>
    useActionTicketAssignment<RequestTicketReassignDTO>(number, service.reassign, `Tiket ${ticketNumber(number)} dialihkan`);
export const useFormTicketReject = (number: number) =>
    useActionTicketAssignment<RequestTicketRejectDTO>(number, service.reject, `Tiket ${ticketNumber(number)} ditolak`);
export const useFormTicketChangeType = (number: number) =>
    useActionTicketAssignment<RequestTicketChangeTypeDTO>(number, service.changeType, "Perubahan disimpan");
export const useFormTicketChangePriority = (number: number) =>
    useActionTicketAssignment<RequestTicketChangePriorityDTO>(number, service.changePriority, "Perubahan disimpan");

export function useFormTicketCreate() {
    const { saved } = useTicketMutationFeedback();
    return useMutation<ResponseTicketCreateDTO, ApiClientError, { body: RequestTicketCreateDTO; files: readonly File[] }>({
        mutationFn: ({ body, files }) => service.create(body, files),
        throwOnError: forbidden,
        onSuccess: ({ replayed: _replayed, ...ticket }) => saved(ticket, `Tiket ${ticketNumber(ticket.number)} dibuat`),
    });
}

export function useFormTicketEdit(number: number) {
    const { saved, recover } = useTicketMutationFeedback();
    return useMutation<ResponseTicketDTO, ApiClientError, RequestTicketEditDTO>({
        mutationFn: (body) => service.edit(number, body),
        throwOnError: forbidden,
        onSuccess: (ticket) => saved(ticket, "Perubahan disimpan"),
        // The dialog explains a locked type and category and reloads the detail itself (ticket ui.md → type_category_locked).
        onError: (error) => { if (apiErrorCode(error) !== TYPE_CATEGORY_LOCKED_CODE) recover(error); },
    });
}

export function useActionTicketCancel(number: number) {
    const { saved, recover } = useTicketMutationFeedback();
    return useMutation<ResponseTicketDTO, ApiClientError, RequestTicketCancelDTO>({
        mutationFn: (body) => service.cancel(number, body),
        throwOnError: forbidden,
        onSuccess: (ticket) => saved(ticket, `Tiket ${ticketNumber(ticket.number)} dibatalkan`),
        onError: recover,
    });
}

export function useTicketTableState() {
    const navigate = useNavigate({ from: "/ticket/" });
    const query = searchOrDefaults(QueryTicketSchema, useSearch({ from: "/(application)/ticket/" }));
    const patch = useCallback((next: Partial<QueryTicketDTO>) =>
        navigate({ search: (previous) => ({ ...previous, ...next }) }), [navigate]);
    const commitSearch = useCallback((value: string) => {
        void patch({ search: normalizeSearchInput(value), page: 1 });
    }, [patch]);
    const { value: search, setValue: setSearch } = useDebouncedUrlInput(query.search ?? "", commitSearch);
    return {
        query,
        search,
        setSearch,
        setStatus: (status: QueryTicketDTO["status"]) => patch({ status, page: 1 }),
        setType: (type: QueryTicketDTO["type"]) => patch({ type, page: 1 }),
        setPage: (page: number) => patch({ page }),
        setPageSize: (take: number) => patch({ take, page: 1 }),
        reset: () => {
            setSearch("");
            return patch({ search: undefined, type: undefined, status: undefined, page: 1 });
        },
    };
}

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import type { ResponseTicketAttachmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import type {
    QueryTicketReplyDTO, RequestTicketReplyDTO, RequestTicketReplyDeleteDTO, RequestTicketAttachmentDeleteDTO,
    ResponseTicketReplyDTO, ResponseTicketReplyCreateDTO,
} from "@ticketing/shared/ticket/reply/reply.schema";
import { ApiClientError } from "@/lib/api";
import { errorAtom, notificationAtom } from "@/shared/store";
import { invalidateTicketCounters } from "../summary/summary.queries";
import { TICKET_KEY } from "../ticket.queries";
import { safeAttachmentUrl } from "./open-attachment";
import { replyQueries } from "./reply.queries";
import * as service from "./reply.service";

export const useReplies = (number: number, query: QueryTicketReplyDTO) => useQuery(replyQueries.list(number, query));

export function useAttachmentLink(number: number) {
    const client = useQueryClient();
    const showError = useSetAtom(errorAtom);
    return async (id: string) => {
        try {
            const link = await service.issueLink(number, id);
            return safeAttachmentUrl(link.url);
        } catch (error) {
            if (error instanceof ApiClientError && error.status === 404) {
                showError({ message: "File tidak ditemukan. Data dimuat ulang." });
                void client.invalidateQueries({ queryKey: [TICKET_KEY], type: "all" });
            }
            throw error;
        }
    };
}

export function useTicketUploadKey() {
    const [initialKey] = useState(() => crypto.randomUUID());
    const submission = useRef<{ key: string; text: string | null; files: readonly File[] }>({
        key: initialKey, text: null, files: [],
    });

    return {
        keyFor(text: string, files: readonly File[]) {
            const previous = submission.current;
            if (previous.text === text && previous.files.length === files.length
                && files.every((file, index) => file === previous.files[index])) return previous.key;
            const key = previous.text === null ? previous.key : crypto.randomUUID();
            submission.current = { key, text, files: [...files] };
            return key;
        },
        forgetKey() { submission.current = { key: crypto.randomUUID(), text: null, files: [] }; },
    };
}

export function isReplyKeyConflict(error: ApiClientError): boolean {
    const body = error.body;
    return error.status === 409 && typeof body === "object" && body !== null
        && "code" in body && body.code === "IDEMPOTENCY_CONFLICT";
}

function useReplyFeedback() {
    const client = useQueryClient();
    const notify = useSetAtom(notificationAtom);
    const errorToast = useSetAtom(errorAtom);
    const refresh = () => {
        const refreshed = client.invalidateQueries({ queryKey: [TICKET_KEY], type: "all" });
        void invalidateTicketCounters(client);
        return refreshed;
    };

    return {
        saved: async (message: string) => {
            await refresh();
            notify({ title: "Tiket Saya", message });
        },
        recover: async (error: ApiClientError, missing: string) => {
            if (error.status !== 404 && error.status !== 409) return;
            if (isReplyKeyConflict(error)) return;
            errorToast({ message: error.status === 409 ? "Tiket sudah berubah. Data dimuat ulang." : missing });
            await refresh();
        },
    };
}

const forbidden = (error: ApiClientError) => error.status === 403;

export function useFormTicketReply(number: number) {
    const { saved, recover } = useReplyFeedback();
    return useMutation<ResponseTicketReplyCreateDTO, ApiClientError, { body: RequestTicketReplyDTO; files: readonly File[] }>({
        mutationFn: ({ body, files }) => service.post(number, body, files),
        throwOnError: forbidden,
        onSuccess: () => saved("Balasan dikirim"),
        onError: (error) => recover(error, "Tiket tidak ditemukan. Data dimuat ulang."),
    });
}

export function useActionDeleteReply(number: number, id: string) {
    const { saved, recover } = useReplyFeedback();
    return useMutation<ResponseTicketReplyDTO, ApiClientError, RequestTicketReplyDeleteDTO>({
        mutationFn: (body) => service.remove(number, id, body),
        throwOnError: forbidden,
        onSuccess: () => saved("Balasan dihapus"),
        onError: (error) => recover(error, "Balasan tidak ditemukan. Data dimuat ulang."),
    });
}

export function useActionDeleteAttachment(number: number, id: string) {
    const { saved, recover } = useReplyFeedback();
    return useMutation<ResponseTicketAttachmentDTO, ApiClientError, RequestTicketAttachmentDeleteDTO>({
        mutationFn: (body) => service.removeAttachment(number, id, body),
        throwOnError: forbidden,
        onSuccess: () => saved("Lampiran dihapus"),
        onError: (error) => recover(error, "Lampiran tidak ditemukan. Data dimuat ulang."),
    });
}

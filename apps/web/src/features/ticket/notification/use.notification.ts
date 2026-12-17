import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiClientError } from "@/lib/api";
import type {
    RequestNotificationSeenDTO,
    ResponseNotificationDTO,
    ResponseNotificationListDTO,
    ResponseNotificationSeenDTO,
} from "@ticketing/shared/ticket/notification/notification.schema";
import * as notificationService from "./notification.service";
import { NOTIFICATION_KEY, notificationQueries } from "./notification.queries";

const EMPTY: ResponseNotificationListDTO["items"] = [];

/** READ — the 20 latest own notifications and the unseen count. A failed poll keeps the last data. */
export function useNotifications() {
    const query = useQuery(notificationQueries.list());
    return {
        items: query.data?.items ?? EMPTY,
        unseenCount: query.data?.unseen_count ?? 0,
        isLoading: query.isLoading,
        isError: query.isError,
        hasData: query.data !== undefined,
        refetch: query.refetch,
    };
}

function useNotificationCache() {
    const qc = useQueryClient();
    const key = notificationQueries.list().queryKey;
    const patch = useCallback(
        (update: (current: ResponseNotificationListDTO) => ResponseNotificationListDTO) =>
            qc.setQueryData<ResponseNotificationListDTO>(key, (current) => (current ? update(current) : current)),
        [qc, key],
    );
    const invalidate = useCallback(() => qc.invalidateQueries({ queryKey: [NOTIFICATION_KEY], type: "all" }), [qc]);
    return { patch, invalidate };
}

/** ACTION — mark own notifications seen up to an id. The server clock sets the time (FS09). */
export function useActionNotificationSeen() {
    const { patch, invalidate } = useNotificationCache();
    return useMutation<ResponseNotificationSeenDTO, ApiClientError, RequestNotificationSeenDTO>({
        mutationFn: (body) => notificationService.markSeen(body),
        onSuccess: (answer, { up_to_id }) => {
            patch((current) => ({
                unseen_count: answer.unseen_count,
                items: current.items.map((item) =>
                    item.id <= up_to_id && item.seen_at === null ? { ...item, seen_at: new Date() } : item,
                ),
            }));
            void invalidate();
        },
    });
}

/** ACTION — mark one own notification read. */
export function useActionNotificationRead() {
    const { patch, invalidate } = useNotificationCache();
    return useMutation<ResponseNotificationDTO, ApiClientError, number>({
        mutationFn: (id) => notificationService.markRead(id),
        onSuccess: (answer) => {
            patch((current) => {
                const before = current.items.find((item) => item.id === answer.id);
                const newlySeen = before !== undefined && before.seen_at === null && answer.seen_at !== null;
                return {
                    unseen_count: newlySeen ? Math.max(0, current.unseen_count - 1) : current.unseen_count,
                    items: current.items.map((item) => (item.id === answer.id ? answer : item)),
                };
            });
            void invalidate();
        },
    });
}

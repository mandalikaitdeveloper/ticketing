import { apiFetch } from "@/lib/api";
import type {
    RequestNotificationSeenDTO,
    ResponseNotificationDTO,
    ResponseNotificationListDTO,
    ResponseNotificationSeenDTO,
} from "@ticketing/shared/ticket/notification/notification.schema";

const BASE = "/notifications";

export const list = (): Promise<ResponseNotificationListDTO> => apiFetch<ResponseNotificationListDTO>(BASE);
export const markSeen = (body: RequestNotificationSeenDTO): Promise<ResponseNotificationSeenDTO> =>
    apiFetch<ResponseNotificationSeenDTO>(`${BASE}/seen`, { method: "POST", json: body });
export const markRead = (id: number): Promise<ResponseNotificationDTO> =>
    apiFetch<ResponseNotificationDTO>(`${BASE}/${id}/read`, { method: "POST" });

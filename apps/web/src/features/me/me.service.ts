import { apiFetch } from "@/lib/api";
import type { ResponseMeSessionDTO } from "@ticketing/shared/me/me.schema";

/** Identity and permissions of the SSO session (GET /api/app/me). Ticketing has no profile edit call. */
export const getSession = async (): Promise<ResponseMeSessionDTO> => {
    return apiFetch<ResponseMeSessionDTO>("/me");
};

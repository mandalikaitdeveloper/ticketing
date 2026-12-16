import type { RequestTargetDefaultDTO, ResponseTargetDefaultDTO } from "@ticketing/shared/ticket/target-default/target-default.schema";
import { apiFetch } from "@/lib/api";

const path = "/target-defaults";

export const read = (): Promise<ResponseTargetDefaultDTO> => apiFetch<ResponseTargetDefaultDTO>(path);
export const save = (body: RequestTargetDefaultDTO): Promise<ResponseTargetDefaultDTO> =>
    apiFetch<ResponseTargetDefaultDTO>(path, { method: "PUT", json: body });

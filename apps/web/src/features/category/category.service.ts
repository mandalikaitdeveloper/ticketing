import { apiFetch } from "@/lib/api";
import type {
    RequestCategoryCreateDTO, RequestCategoryUpdateDTO, ResponseCategoryItemDTO, ResponseCategoryListDTO,
} from "@ticketing/shared/category/category.schema";

const BASE = "/categories";

export const list = (): Promise<ResponseCategoryListDTO> => apiFetch<ResponseCategoryListDTO>(BASE);
export const create = (body: RequestCategoryCreateDTO): Promise<ResponseCategoryItemDTO> =>
    apiFetch<ResponseCategoryItemDTO>(BASE, { method: "POST", json: body });
export const update = (id: string, body: RequestCategoryUpdateDTO): Promise<ResponseCategoryItemDTO> =>
    apiFetch<ResponseCategoryItemDTO>(`${BASE}/${id}`, { method: "PATCH", json: body });
export const deactivate = (id: string): Promise<ResponseCategoryItemDTO> =>
    apiFetch<ResponseCategoryItemDTO>(`${BASE}/${id}/deactivate`, { method: "POST" });
export const activate = (id: string): Promise<ResponseCategoryItemDTO> =>
    apiFetch<ResponseCategoryItemDTO>(`${BASE}/${id}/activate`, { method: "POST" });

import { apiFetch } from "@/lib/api";
import type {
    QueryDepartmentDTO, RequestDepartmentDTO, ResponseDepartmentDTO, ResponseDepartmentListDTO,
} from "@ticketing/shared/department/department.schema";

const BASE = "/departments";

export const list = (params: QueryDepartmentDTO): Promise<ResponseDepartmentListDTO> =>
    apiFetch<ResponseDepartmentListDTO>(BASE, { searchParams: params });

export const rename = (slug: string, body: RequestDepartmentDTO): Promise<ResponseDepartmentDTO> =>
    apiFetch<ResponseDepartmentDTO>(`${BASE}/${encodeURIComponent(slug)}`, { method: "PATCH", json: body });

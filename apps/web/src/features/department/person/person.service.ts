import type { QueryPersonDTO, ResponsePersonListDTO } from "@ticketing/shared/department/person/person.schema";
import { apiFetch } from "@/lib/api";

export const list = (query: Pick<QueryPersonDTO, "it_staff" | "take">): Promise<ResponsePersonListDTO> =>
    apiFetch<ResponsePersonListDTO>("/persons", { searchParams: query });

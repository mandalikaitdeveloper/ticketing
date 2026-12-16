import type { Prisma } from "@prisma/client";
import prisma from "../../../config/prisma.js";
import { NotFoundError } from "../../../lib/errors.js";
import { isPrismaNotFoundError } from "../../../lib/prisma-errors.js";
import { GetPagination } from "../../../lib/utils/pagination.js";
import type { PaginatedResponse } from "../../../types/index.js";
import type { QueryDepartmentDTO, RequestDepartmentDTO, ResponseDepartmentDTO } from "./department.schema.js";

const NOT_FOUND = "Departemen tidak ditemukan";

const DEPARTMENT_SELECT = { id: true, slug: true, display_name: true, created_at: true } satisfies Prisma.DepartmentSelect;

/** Departments are created by the login only (BR8), so this feature lists and renames. Fixed order: slug, then id (D10). */
export const listDepartments = async (
    query: QueryDepartmentDTO,
): Promise<PaginatedResponse<ResponseDepartmentDTO, QueryDepartmentDTO>> => {
    const page = Number(query.page ?? 1);
    const { skip, take } = GetPagination(page, Number(query.take ?? 20));
    const where: Prisma.DepartmentWhereInput = query.search
        ? {
              OR: [
                  { slug: { contains: query.search, mode: "insensitive" } },
                  { display_name: { contains: query.search, mode: "insensitive" } },
              ],
          }
        : {};
    const [items, total] = await Promise.all([
        prisma.department.findMany({ where, select: DEPARTMENT_SELECT, orderBy: [{ slug: "asc" }, { id: "asc" }], skip, take }),
        prisma.department.count({ where }),
    ]);
    return { items, total, page, take, query };
};

/** Set the display name of one department (BR9). The other rows stay unchanged. */
export const renameDepartment = async (slug: string, data: RequestDepartmentDTO): Promise<ResponseDepartmentDTO> => {
    try {
        return await prisma.department.update({
            where: { slug },
            data: { display_name: data.display_name.trim() },
            select: DEPARTMENT_SELECT,
        });
    } catch (error) {
        if (isPrismaNotFoundError(error)) throw new NotFoundError(NOT_FOUND);
        throw error;
    }
};

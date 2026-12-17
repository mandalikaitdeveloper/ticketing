import type { Context } from "hono";
import { sendSuccess } from "../../../lib/api.response.js";
import { logActivity } from "../../../lib/activity-logger.js";
import { getValidated } from "../../../lib/validator.js";
import * as departmentService from "./department.service.js";
import type { ParamDepartmentDTO, QueryDepartmentDTO, RequestDepartmentDTO } from "./department.schema.js";

export const listHandler = async (c: Context) => {
    const query = getValidated<QueryDepartmentDTO>(c, "query");
    return sendSuccess(c, await departmentService.listDepartments(query), 200);
};

export const renameHandler = async (c: Context) => {
    const { slug } = getValidated<ParamDepartmentDTO>(c, "param");
    const body = getValidated<RequestDepartmentDTO>(c, "json");
    const department = await departmentService.renameDepartment(slug, body);
    await logActivity(c, "UPDATE", `Nama departemen: ${slug}`);
    return sendSuccess(c, department, 200);
};

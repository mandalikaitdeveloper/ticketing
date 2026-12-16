import type { Context } from "hono";
import { logActivity } from "../../../lib/activity-logger.js";
import { sendSuccess } from "../../../lib/api.response.js";
import { getValidated } from "../../../lib/validator.js";
import type { ParamCategoryDTO, RequestCategoryCreateDTO, RequestCategoryUpdateDTO } from "./category.schema.js";
import * as categoryService from "./category.service.js";

export const listHandler = async (c: Context) => sendSuccess(c, await categoryService.listCategories(), 200);

/** One CREATE row after the commit (AC20). */
export const addHandler = async (c: Context) => {
    const body = getValidated<RequestCategoryCreateDTO>(c, "json");
    const created = await categoryService.addCategory(body);
    await logActivity(c, "CREATE", `Tambah kategori ${created.name} (urutan ${created.sort_order})`);
    return sendSuccess(c, created, 201);
};

/** An UPDATE row with the old and the new values, only when a value changed (flow.md → Rename and reorder). */
export const updateHandler = async (c: Context) => {
    const { id } = getValidated<ParamCategoryDTO>(c, "param");
    const body = getValidated<RequestCategoryUpdateDTO>(c, "json");
    const result = await categoryService.updateCategory(id, body);
    if (result.changed) {
        const { before, category } = result;
        await logActivity(c, "UPDATE", `Ubah kategori ${before.name} (urutan ${before.sort_order}) menjadi ${category.name} (urutan ${category.sort_order})`);
    }
    return sendSuccess(c, result.category, 200);
};

/** An UPDATE row only when the flag changed (A2, AC16). */
export const deactivateHandler = async (c: Context) => {
    const { id } = getValidated<ParamCategoryDTO>(c, "param");
    const result = await categoryService.deactivateCategory(id);
    if (result.changed) await logActivity(c, "UPDATE", `Nonaktifkan kategori ${result.category.name}`);
    return sendSuccess(c, result.category, 200);
};

export const activateHandler = async (c: Context) => {
    const { id } = getValidated<ParamCategoryDTO>(c, "param");
    const result = await categoryService.activateCategory(id);
    if (result.changed) await logActivity(c, "UPDATE", `Aktifkan kategori ${result.category.name}`);
    return sendSuccess(c, result.category, 200);
};

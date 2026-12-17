import { z } from "zod";
import { ApiClientError } from "@/lib/api";
import {
    CATEGORY_SORT_ORDER_MAX, CATEGORY_SORT_ORDER_MIN, RequestCategoryCreateSchema,
    type RequestCategoryCreateDTO, type RequestCategoryUpdateDTO, type ResponseCategoryItemDTO,
} from "@ticketing/shared/category/category.schema";

const SORT_ORDER_MESSAGE = `Isi Urutan antara ${CATEGORY_SORT_ORDER_MIN} dan ${CATEGORY_SORT_ORDER_MAX}.`;
const SortOrderRule = RequestCategoryCreateSchema.shape.sort_order;

// The field holds text. A filled value goes through the range rule of the shared schema, so the web keeps no copy of it.
const checkSortOrder = (value: { sort_order: string }, ctx: z.RefinementCtx, required: boolean): void => {
    if (value.sort_order === "") {
        if (required) ctx.addIssue({ code: "custom", path: ["sort_order"], message: SORT_ORDER_MESSAGE });
        return;
    }
    const result = SortOrderRule.safeParse(Number(value.sort_order));
    if (!result.success) ctx.addIssue({ code: "custom", path: ["sort_order"], message: result.error.issues[0]?.message ?? SORT_ORDER_MESSAGE });
};

export const CategoryCreateFormSchema = RequestCategoryCreateSchema
    .extend({ sort_order: z.string().trim() })
    .superRefine((value, ctx) => checkSortOrder(value, ctx, false));
export type CategoryCreateFormValues = z.input<typeof CategoryCreateFormSchema>;

export const CategoryEditFormSchema = RequestCategoryCreateSchema
    .extend({ sort_order: z.string().trim() })
    .superRefine((value, ctx) => checkSortOrder(value, ctx, true));
export type CategoryEditFormValues = z.input<typeof CategoryEditFormSchema>;

export const toCategoryCreateFormValues = (): CategoryCreateFormValues => ({ name: "", sort_order: "" });

export const toCategoryEditFormValues = (item: ResponseCategoryItemDTO): CategoryEditFormValues =>
    ({ name: item.name, sort_order: String(item.sort_order) });

// An empty Urutan sends no sort_order: the server puts the category last (AC3).
export function toCategoryCreateRequest(values: z.output<typeof CategoryCreateFormSchema>): RequestCategoryCreateDTO {
    return { name: values.name, ...(values.sort_order === "" ? {} : { sort_order: Number(values.sort_order) }) };
}

// Only the changed fields. An empty object means nothing changed, and the dialog sends no request.
export function toCategoryUpdateRequest(
    values: z.output<typeof CategoryEditFormSchema>,
    current: ResponseCategoryItemDTO,
): RequestCategoryUpdateDTO {
    const sortOrder = Number(values.sort_order);
    return {
        ...(values.name !== current.name ? { name: values.name } : {}),
        ...(sortOrder !== current.sort_order ? { sort_order: sortOrder } : {}),
    };
}

export const isCategoryNameTaken = (error: unknown): boolean =>
    error instanceof ApiClientError && error.status === 409 &&
    typeof error.body === "object" && error.body !== null && "code" in error.body && error.body.code === "CATEGORY_NAME_TAKEN";

// handleApiFormError handles only 400/422 with details; other statuses need a root message.
export const formErrorMessage = (error: unknown): string =>
    error instanceof ApiClientError && error.message ? error.message : "Terjadi kesalahan. Coba lagi.";

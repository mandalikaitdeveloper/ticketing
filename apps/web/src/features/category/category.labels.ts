import { z } from "zod";
import type { ResponseCategoryItemDTO } from "@ticketing/shared/category/category.schema";

export const CATEGORY_STATUS_TABS = ["all", "active", "inactive"] as const;
export type CategoryStatusTab = (typeof CATEGORY_STATUS_TABS)[number];

export const CATEGORY_STATUS_LABELS: Record<CategoryStatusTab, string> = {
    all: "Semua",
    active: "Aktif",
    inactive: "Nonaktif",
};

// URL state of the list (FD04): an unknown status falls back to the default tab "Semua".
export const CategorySearchSchema = z.object({
    status: z.enum(CATEGORY_STATUS_TABS).optional().catch(undefined),
});
export type CategorySearch = z.infer<typeof CategorySearchSchema>;

// The tabs split the one bounded read. The server decides the order, so the split keeps it (BR4, BR9).
export const filterCategoriesByStatus = (items: readonly ResponseCategoryItemDTO[], status: CategoryStatusTab): ResponseCategoryItemDTO[] =>
    status === "all" ? [...items] : items.filter((item) => item.is_active === (status === "active"));

export const categoryStatusCounts = (items: readonly ResponseCategoryItemDTO[]): Record<CategoryStatusTab, number> => {
    const active = items.filter((item) => item.is_active).length;
    return { all: items.length, active, inactive: items.length - active };
};

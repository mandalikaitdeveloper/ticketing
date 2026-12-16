import { FG_GROUPING_ROLE_VALUES } from "@ticketing/shared/fg-grouping/fg-grouping.schema";
import { finishedGoodsStatusLabel } from "@/features/finished-goods/finished-goods.labels";

export type FgGroupingRole = (typeof FG_GROUPING_ROLE_VALUES)[number];

// ERP FORECAST_ROLE_LABEL. These ERP terms are a user-approved exception to FU08
// (docs/modules/fg-grouping/README.md → Clarifications).
export const FG_GROUPING_ROLE_LABELS: Record<FgGroupingRole, string> = {
    MAIN_BOTTLE: "Main Bottle",
    VIAL: "Vial",
    ATOMIZER: "Atomizer",
    SINGLE: "Single",
};

const NO_ROLE = "-";

/** Label of a member role; a member without a role shows a dash. */
export const fgGroupingRoleLabel = (role: FgGroupingRole | null): string =>
    role === null ? NO_ROLE : FG_GROUPING_ROLE_LABELS[role];

/** A member status looks like the same status in Daftar Produk (ui.md → Role labels). */
export const fgGroupingStatusLabel = finishedGoodsStatusLabel;

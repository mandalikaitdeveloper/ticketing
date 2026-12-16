import type {
    WAREHOUSE_STOCK_ROLE_VALUES,
    WAREHOUSE_TYPE_VALUES,
} from "@ticketing/shared/warehouse/warehouse.schema";

export type WarehouseType = (typeof WAREHOUSE_TYPE_VALUES)[number];

// ERP labels (docs/modules/warehouse/ui.md → List and Detail).
export const WAREHOUSE_TYPE_LABELS: Record<WarehouseType, string> = {
    FINISH_GOODS: "Finished Goods",
    RAW_MATERIAL: "Raw Material",
};

export const WAREHOUSE_STOCK_ROLE_LABELS: Record<(typeof WAREHOUSE_STOCK_ROLE_VALUES)[number], string> = {
    STANDARD: "Standard",
    QC_INCOMING: "QC Incoming",
};

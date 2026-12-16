import type { OUTLET_TYPE_VALUES } from "@ticketing/shared/outlet/outlet.schema";

export type OutletType = (typeof OUTLET_TYPE_VALUES)[number];

// ERP labels (docs/modules/outlet/ui.md → List). The Gudang detail uses the same labels.
export const OUTLET_TYPE_LABELS: Record<OutletType, string> = {
    RETAIL: "Retail",
    ONLINE: "Online",
    POPUP: "Pop-up",
};

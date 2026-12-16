# Template — `@ticketing/shared` import contract

Path: `packages/shared/src/<module>/<scope>/import/import.schema.ts`. Test next to it:
`import.schema.test.ts`. Replace `<X>`, `<x>`, and the columns. Example: `<X>` = `DemandForecast` (rows: SKU, distribution center, period, quantity). No Ticketing
reference yet; follow the template. For the schema layout read `packages/shared/src/activity-log/`.

```ts
import { z } from "zod";

// Header map: one source for import AND export headers (export-csv round trip).
export const <X>_IMPORT_HEADERS = {
  sku: "SKU",
  distribution_center: "DISTRIBUTION CENTER",
  period: "PERIOD",
  quantity: "QUANTITY",
} as const;

export const <X>_IMPORT_REQUIRED_HEADERS = [<X>_IMPORT_HEADERS.sku, <X>_IMPORT_HEADERS.distribution_center, <X>_IMPORT_HEADERS.period, <X>_IMPORT_HEADERS.quantity] as const;

// Row schema: keys are the header strings. Cells arrive as strings. No z.coerce (H02).
export const <X>ImportRowSchema = z.object({
  [<X>_IMPORT_HEADERS.sku]: z.string().trim().min(1, "SKU wajib diisi").max(50),
  [<X>_IMPORT_HEADERS.distribution_center]: z.string().trim().min(1, "Pusat Distribusi wajib diisi").max(15).regex(/^[A-Z0-9-]+$/, "Kode hanya huruf, angka, tanda hubung"),
  [<X>_IMPORT_HEADERS.period]: z.string().trim().regex(/^\d{4}-\d{2}$/, "Periode harus berformat YYYY-MM"),
  [<X>_IMPORT_HEADERS.quantity]: z.string().trim().min(1, "Jumlah wajib diisi"),   // parsed to a number after safeParse, not z.coerce
});
export type <X>ImportRowDTO = z.infer<typeof <X>ImportRowSchema>;

export const <X>ImportModeSchema = z.enum(["skip", "update"]);
export type <X>ImportModeDTO = z.infer<typeof <X>ImportModeSchema>;

export const <X>ImportStateSchema = z.enum(["queued", "active", "completed", "failed"]);
export type <X>ImportStateDTO = z.infer<typeof <X>ImportStateSchema>;

export const <X>ImportIssueSchema = z.object({
  row_number: z.number().int().min(2),          // row 1 is the header
  message: z.string(),
});

export const <X>ImportPreviewRowSchema = z.object({
  row_number: z.number().int().min(2),
  sku: z.string(),
  distribution_center: z.string(),
  period: z.string(),
  quantity: z.string(),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
});
export type <X>ImportPreviewRowDTO = z.infer<typeof <X>ImportPreviewRowSchema>;

export const Response<X>ImportPreviewSchema = z.object({
  import_id: z.uuid(),
  total: z.number().int().nonnegative(),
  valid: z.number().int().nonnegative(),
  invalid: z.number().int().nonnegative(),
  rows: z.array(<X>ImportPreviewRowSchema),
});
export type Response<X>ImportPreviewDTO = z.infer<typeof Response<X>ImportPreviewSchema>;

export const Request<X>ImportSchema = z.object({
  import_id: z.uuid(),
  mode: <X>ImportModeSchema,
});
export type Request<X>ImportDTO = z.input<typeof Request<X>ImportSchema>;

export const Param<X>ImportSchema = z.object({ import_id: z.uuid() });
export type Param<X>ImportDTO = z.infer<typeof Param<X>ImportSchema>;

export const ResponseEnqueue<X>ImportSchema = z.object({
  import_id: z.uuid(),
  state: <X>ImportStateSchema,
});
export type ResponseEnqueue<X>ImportDTO = z.infer<typeof ResponseEnqueue<X>ImportSchema>;

export const Response<X>ImportResultSchema = z.object({
  import_id: z.uuid(),
  total: z.number().int().nonnegative(),
  created: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  issues: z.array(<X>ImportIssueSchema),
});
export type Response<X>ImportResultDTO = z.infer<typeof Response<X>ImportResultSchema>;

export const Response<X>ImportStatusSchema = z.object({
  import_id: z.uuid(),
  state: <X>ImportStateSchema,
  progress: z.number().min(0).max(100),
  attempts_made: z.number().int().nonnegative(),
  failed_reason: z.string().nullable(),
  result: Response<X>ImportResultSchema.nullable(),     // null until the first chunk or completion
});
export type Response<X>ImportStatusDTO = z.infer<typeof Response<X>ImportStatusSchema>;
```

Backend-only, in `apps/api/.../import/import.schema.ts` (not shared, J04):

```ts
export * from "@ticketing/shared/<module>/<scope>/import/import.schema";

export const <X>ImportJobPayloadSchema = z.object({
  import_id: z.uuid(),
  actor_email: z.string().email(),
  mode: <X>ImportModeSchema,
  payload_hash: z.string().length(64),
});
export type <X>ImportJobPayloadDTO = z.infer<typeof <X>ImportJobPayloadSchema>;
```

The permission key goes in `packages/shared/src/rbac/permissions.ts`, for example
`<scope>Import: { key: "ticketing:<scope>:import", description: "Import CSV <scope>", group: "<Group>" }` (example key; a real key also goes into the regenerated ERP manifest (ADR 0011)).

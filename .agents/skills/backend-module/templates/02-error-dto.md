# Template 02 — Errors and the Shared Contract (Schemas + DTOs)

## Errors (in the service file)

Ticketing has no per-module error enum. A service throws `AppError` subclasses from
`src/lib/errors.ts` (E01). Repeated errors become module-private factories at the top of the
service, so every path uses the same message and code:

```ts
import { BadRequestError, ConflictError, NotFoundError } from "../../../lib/errors.js";

const distributionCenterNotFound = () => new NotFoundError("Pusat Distribusi tidak ditemukan");
const alreadyInTrash = () => new BadRequestError("Pusat Distribusi sudah ada di trash");
const staleVersion = () => new ConflictError("Versi dokumen sudah berubah, muat ulang data", "STALE_VERSION");
```

- Messages are Indonesian and safe to show (E04).
- Pass a specific `code` when the frontend must react differently (`STALE_VERSION`,
  `IDEMPOTENCY_CONFLICT`, `ALLOCATION_EXCEEDS_AVAILABLE`). Write the codes in the module's `api.md`.
- Map Prisma errors with `src/lib/prisma-errors.ts` (E03): duplicate → 400, not found → 404,
  FK RESTRICT → 409.

## The contract — `packages/shared/src/distribution-center/distribution-center.schema.ts`

```ts
import { z } from "zod";
import { zDate, zQueryBool, zQueryNumber } from "../lib/boundary.js";
import { DistributionCenterStatus } from "../enums.js";

// Request: every field a client may send. Server-computed fields (slug, updated_by, timestamps) are absent (S10).
export const RequestDistributionCenterSchema = z.object({
  code: z.string().trim().min(1, "Kode wajib diisi").max(15)
    .regex(/^[A-Za-z0-9-]+$/, { message: "Kode hanya boleh huruf, angka, dan tanda hubung" }),
  name: z.string().trim().min(1, "Nama Pusat Distribusi wajib diisi").max(100),
  region: z.string().trim().max(100).transform((value) => value === "" ? null : value).nullable().optional(),
  status: z.enum(DistributionCenterStatus).default("ACTIVE"),
});
export type RequestDistributionCenterDTO = z.input<typeof RequestDistributionCenterSchema>;

// Response: one schema for detail and list items.
export const ResponseDistributionCenterSchema = z.object({
  code: z.string(),
  name: z.string(),
  slug: z.string(),
  region: z.string().nullable(),
  status: z.enum(DistributionCenterStatus),
  updated_by: z.string().nullable(),
  deleted_at: zDate.nullable(),
  created_at: zDate,
  updated_at: zDate,
});
export type ResponseDistributionCenterDTO = z.infer<typeof ResponseDistributionCenterSchema>;

export const DISTRIBUTION_CENTER_SORT_KEYS = ["name", "region", "updated_at", "created_at"] as const;

// Query: URL strings → validated values through the boundary helpers (no z.coerce, R009).
export const QueryDistributionCenterSchema = z.object({
  page: zQueryNumber.pipe(z.number().int().positive()).default(1).optional(),
  take: zQueryNumber.pipe(z.number().int().positive().max(500)).default(25).optional(),
  search: z.string().trim().optional(),
  status: z.enum(DistributionCenterStatus).optional(),
  sortBy: z.enum(DISTRIBUTION_CENTER_SORT_KEYS).default("updated_at").optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc").optional(),
  trash: zQueryBool.optional(),
});
export type QueryDistributionCenterDTO = z.infer<typeof QueryDistributionCenterSchema>;

// Param: used by the route only.
export const ParamDistributionCenterSchema = z.object({
  slug: z.string().trim().min(1, "Slug Pusat Distribusi tidak valid"),
});
export type ParamDistributionCenterDTO = z.infer<typeof ParamDistributionCenterSchema>;
```

Rules (H01, H02):
- Base pairs only. No `RequestCreateDistributionCenterSchema`, no `RequestUpdateDistributionCenterSchema`, no exported
  `Partial<…>` type. The route uses `RequestDistributionCenterSchema.omit({ code: true }).partial()` inline; the service takes
  `Partial<Omit<RequestDistributionCenterDTO, "code">>`.
- `z.input<>` for the Request DTO; `z.infer<>` for Response, Query, Param.
- Enums from `../enums.js`; never inline arrays, never `@prisma/client`.
- A list returns `PaginatedResponse<ResponseDistributionCenterDTO, QueryDistributionCenterDTO>` (from `@ticketing/shared`). No list schema.
- Booleans in a query use `zQueryBool`; numbers use `zQueryNumber.pipe(...)`; dates use `zDate`.
- Add schema tests next to the file (`distribution-center.schema.test.ts` style) for boundary cases: empty
  string to `null`, max lengths, invalid enum, query numbers.

## The BE re-export — `apps/api/src/modules/application/distribution-center/distribution-center.schema.ts`

```ts
export * from "@ticketing/shared/distribution-center/distribution-center.schema";
```

Add only BE-internal schemas below the re-export: BullMQ job payloads, CSV sanitizers, export
column constants. (`activity-log/activity-log.schema.ts` shows the one-line re-export.) Never a wire schema.

## Wire mapping in the service

```ts
const mapResponse = (row: DistributionCenter): ResponseDistributionCenterDTO => ({
    code: row.code,
    name: row.name,
    slug: row.slug,
    region: row.region,
    status: row.status,
    updated_by: row.updated_by,
    deleted_at: row.deleted_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
});
```

The mapper drops internal columns (`id`) (H04). Convert `Decimal` fields
deliberately when the DTO declares a number.

# Template 04 — `<feature>.service.ts`

The service holds the business rules and every Prisma call (A04, A05). Functional exports, no
class. It never imports `hono`. Mutating functions take `actorEmail: string` (or an actor object
with `id` and `email` when the module needs the account id) as the last parameter (S10).

```ts
import prisma from "../../../config/prisma.js";
import { Prisma, type DistributionCenter } from "@prisma/client";
import { GetPagination } from "../../../lib/utils/pagination.js";
import { BadRequestError, NotFoundError } from "../../../lib/errors.js";
import { isPrismaNotFoundError, isPrismaUniqueErrorOn } from "../../../lib/prisma-errors.js";
import type { PaginatedResponse } from "../../../types/index.js";
import type {
    QueryDistributionCenterDTO, RequestDistributionCenterDTO, ResponseDistributionCenterDTO,
} from "./distribution-center.schema.js";

// ── Private helpers ── (template 03: DISTRIBUTION_CENTER_SORT_KEYS, buildListWhere, buildOrderBy, mapResponse)

const distributionCenterNotFound = () => new NotFoundError("Pusat Distribusi tidak ditemukan");

/** Ticketing has no shared slug helper yet. A second module that needs one moves this to `src/lib/` (A08). */
const toSlug = (name: string): string =>
    name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Maps a unique violation to the field the user must change (E03). */
const mapDuplicate = (err: unknown): never => {
    if (isPrismaUniqueErrorOn(err, "code")) throw new BadRequestError("Kode Pusat Distribusi sudah digunakan");
    if (isPrismaUniqueErrorOn(err, "slug")) throw new BadRequestError("Nama Pusat Distribusi sudah digunakan");
    throw err;
};

// ── Exported service functions ───────────────────────────────────────────────

/** Lists active (or trashed) distribution centers with filters, sort, and offset pagination. */
export const list = async (query: QueryDistributionCenterDTO): Promise<PaginatedResponse<ResponseDistributionCenterDTO, QueryDistributionCenterDTO>> => {
    const { skip, take } = GetPagination(Number(query.page ?? 1), Number(query.take ?? 25));
    const where = buildListWhere(query);
    const [items, total] = await Promise.all([
        prisma.distributionCenter.findMany({ where, skip, take, orderBy: buildOrderBy(query) }),
        prisma.distributionCenter.count({ where }),
    ]);
    return { items: items.map(mapResponse), total, page: Number(query.page ?? 1), take, query };
};

/** Returns one active distribution center. Throws NotFoundError when missing or trashed. */
export const detail = async (slug: string): Promise<ResponseDistributionCenterDTO> => {
    const row = await prisma.distributionCenter.findUnique({ where: { slug } });
    if (!row || row.deleted_at !== null) throw distributionCenterNotFound();
    return mapResponse(row);
};

/** Creates a distribution center. Throws BadRequestError on a duplicate code or name. */
export const create = async (data: RequestDistributionCenterDTO, actorEmail: string): Promise<ResponseDistributionCenterDTO> => {
    const slug = toSlug(data.name);                               // server-computed identity (S10)
    try {
        const row = await prisma.distributionCenter.create({
            data: { ...data, code: data.code.toUpperCase(), slug, updated_by: actorEmail },
        });
        return mapResponse(row);
    } catch (err: unknown) {
        return mapDuplicate(err);                                 // no pre-check SELECT (TOCTOU)
    }
};

/** Updates a distribution center. The code and the slug never change. Throws NotFoundError or BadRequestError. */
export const update = async (slug: string, data: Partial<Omit<RequestDistributionCenterDTO, "code">>, actorEmail: string): Promise<ResponseDistributionCenterDTO> => {
    try {
        const updated = await prisma.distributionCenter.updateMany({
            where: { slug, deleted_at: null },                    // guard in the write (D12)
            data: { ...data, updated_by: actorEmail },
        });
        if (updated.count === 0) throw distributionCenterNotFound();
    } catch (err: unknown) {
        if (err instanceof NotFoundError) throw err;
        mapDuplicate(err);
    }
    return detail(slug);
};

/** Moves a distribution center to the trash. Throws NotFoundError, or BadRequestError when already trashed. */
export const softDelete = async (slug: string, actorEmail: string): Promise<{ deleted: boolean }> => {
    const existing = await prisma.distributionCenter.findUnique({ where: { slug } });
    if (!existing) throw distributionCenterNotFound();
    const result = await prisma.distributionCenter.updateMany({
        where: { slug, deleted_at: null },
        data: { deleted_at: new Date(), updated_by: actorEmail },
    });
    if (result.count === 0) throw new BadRequestError("Pusat Distribusi sudah ada di trash");
    return { deleted: true };
};
```

Rules this template shows:
- Name the input `data` so `prisma.x.update({ where, data })` reads naturally; Prisma skips
  `undefined` fields and writes `null` for an explicit clear.
- Two or more writes → one `prisma.$transaction(async (tx) => …)` (D03, R003). The example writes
  once per function, so it needs none.
- A state change is a conditional write with a `count` check (D12), not read-then-write.
- No `await` inside a loop over rows (D09). No external IO inside a transaction (D03).
- A best-effort side effect (for example a cache refresh) runs after the write with `void` (C03). A required side effect is a
  BullMQ job (`backend-jobs`).
- JSDoc line on every exported function that throws (G14).

## Document services (stock position, quantity, status)

A function that changes an allocated quantity or the status of a document (for example approving
or releasing a replenishment plan) adds the steps below, in this order. No Ticketing reference yet; follow
the template.

1. `idempotency_key` in the Request schema; `scope = \`${OPERATION}:${actor.id}\``;
   `requestHash` = a hash of the request fields (S11).
2. Replay check before any other check.
3. `prisma.$transaction`: document-number or row lock (D14) → replay check again → version and
   status checks (D12) → effect rows with the idempotency fields → change row (S02, S17).
4. `catch` → `resolveConcurrent` maps the unique race on (scope, key) to the winner's result.
5. The result carries `replayed: boolean` so the controller can return 200 instead of 201 for a replay.

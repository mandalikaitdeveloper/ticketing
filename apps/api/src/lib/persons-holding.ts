import { Prisma } from "@prisma/client";
import type { PermissionKey } from "@ticketing/shared/rbac/permissions";

/**
 * Holders of a key (docs/modules/rbac/flow.md → Holders of a key, README BR10). The snapshot is the key set of the
 * last login (`person_permissions`). One helper per query style, so a reader names its key and not the table.
 * Business-agnostic: it imports nothing from `src/modules/` (A08). `is_system` has no row here; the bypass is not a key.
 */

/** ORM condition: the person holds the key. Spread it into a `Prisma.PersonWhereInput`. */
export const holdersOf = (key: PermissionKey): Prisma.PersonWhereInput => ({
    permissions: { some: { permission_key: key } },
});

/** Raw SQL condition (EXISTS). `personId` is the column of the persons row, for example `Prisma.sql\`p.id\``. */
export const holdsKeySql = (key: PermissionKey, personId: Prisma.Sql): Prisma.Sql =>
    Prisma.sql`EXISTS (SELECT 1 FROM person_permissions pp WHERE pp.person_id = ${personId} AND pp.permission_key = ${key})`;

/** The ids of the holders, read through the caller's client or transaction. */
export async function personIdsHolding(client: Prisma.TransactionClient, key: PermissionKey): Promise<string[]> {
    const rows = await client.person.findMany({ where: holdersOf(key), select: { id: true } });
    return rows.map((row) => row.id);
}

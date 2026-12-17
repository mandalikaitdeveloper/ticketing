import type { Prisma } from "@prisma/client";
import { isValidPermissionKey } from "@ticketing/shared/rbac/permissions";

/**
 * Person directory write for the login (docs/modules/department/flow.md → Login write, ADR 0012, plan N7 and N8).
 *
 * A deliberate use of `cross-module.md` row 1: this file writes the business tables `departments` and `persons`
 * from `src/lib/`. It holds no product rule. It writes the values that it receives, takes a transaction client,
 * and imports nothing from `src/modules/`.
 *
 * Lock order (the only code path that writes these tables): the login lock of the sub (`lockLoginOfSub`) first, then
 * `departments`, then `persons`. The login lock serializes the logins of one sub, so the existence check of a login
 * without a key (BR4, Q2) sees a person row that a parallel first login has inserted: the check cannot miss an
 * uncommitted insert. It ends with the transaction. The conflict
 * row lock of each upsert is the only lock. Two parallel logins wait on the unique index and then run the
 * `DO UPDATE` branch, so neither gets a 500 (AB4, AB6).
 */

export type PersonLoginValues = {
    sub: string;
    email: string;
    name: string;
    is_system: boolean;
    /** ERP division slug of this login. `null` gives a person without a department (BR10). */
    division: string | null;
    position: string | null;
    /** Ticketing keys of this login. Only keys that exist in the registry are stored (AB6). */
    keys: readonly string[];
    /** The start of the session. An older value never overwrites a newer row (AB5). */
    started_at: Date;
};

/**
 * Take the transaction advisory lock of one sub. Call it first in the login transaction, before any read or write of
 * `persons`. The key is a stable 64-bit hash of the sub with a fixed prefix. A tagged template only (D04); the function
 * returns `void`, which the pg adapter cannot read, so the result is cast to text.
 */
export const lockLoginOfSub = (tx: Prisma.TransactionClient, sub: string) =>
    tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`person-login:${sub}`}, 0))::text AS locked`;

/**
 * Upsert the department of the division (only when it is not null), then the person.
 * Call it inside the login transaction and pass the transaction client (D03, R011).
 * The caller decides whether the login earns a row (BR4); this function always writes one.
 */
export async function recordLogin(tx: Prisma.TransactionClient, values: PersonLoginValues): Promise<void> {
    let departmentId: string | null = null;
    if (values.division !== null) {
        const rows = await tx.$queryRaw<{ id: string }[]>`
            INSERT INTO departments (id, slug, created_at, updated_at)
            VALUES (gen_random_uuid()::text, ${values.division}, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC')
            ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
            RETURNING id`;
        departmentId = rows[0]?.id ?? null;
    }

    // `::timestamp` drops the zone of the ISO string, so the stored value is the UTC instant (the column holds UTC).
    const startedAt = values.started_at.toISOString();
    const written = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO persons (
            id, sub, email, name, is_system, department_id, position,
            last_login_at, created_at, updated_at
        )
        VALUES (
            gen_random_uuid()::text, ${values.sub}, ${values.email}, ${values.name}, ${values.is_system}, ${departmentId}, ${values.position},
            ${startedAt}::timestamp, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC'
        )
        ON CONFLICT (sub) DO UPDATE SET
            email = EXCLUDED.email,
            name = EXCLUDED.name,
            is_system = EXCLUDED.is_system,
            department_id = EXCLUDED.department_id,
            position = EXCLUDED.position,
            last_login_at = EXCLUDED.last_login_at,
            updated_at = NOW() AT TIME ZONE 'UTC'
        WHERE persons.last_login_at <= EXCLUDED.last_login_at
        RETURNING id`;

    // An older login writes no row (AB5), so it replaces no keys either. The person row lock above serializes the
    // key writes of two parallel logins of one sub: the second waits for the first transaction to end.
    const personId = written[0]?.id;
    if (personId === undefined) return;
    const keys = [...new Set(values.keys.filter(isValidPermissionKey))];
    await tx.$executeRaw`DELETE FROM person_permissions WHERE person_id = ${personId} AND permission_key <> ALL(${keys}::text[])`;
    await tx.$executeRaw`
        INSERT INTO person_permissions (person_id, permission_key)
        SELECT ${personId}, k FROM unnest(${keys}::text[]) AS k
        ON CONFLICT DO NOTHING`;
}

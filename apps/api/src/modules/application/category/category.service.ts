import type { Prisma } from "@prisma/client";
import prisma from "../../../config/prisma.js";
import { ConflictError, NotFoundError, ValidationError } from "../../../lib/errors.js";
import { isPrismaNotFoundError, isPrismaUniqueError } from "../../../lib/prisma-errors.js";
import {
    CATEGORY_LIMIT,
    CATEGORY_SORT_ORDER_MAX,
    type RequestCategoryCreateDTO,
    type RequestCategoryUpdateDTO,
    type ResponseCategoryItemDTO,
    type ResponseCategoryListDTO,
} from "./category.schema.js";

const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

/**
 * The one key of the advisory lock over the category set (flow.md → Set lock, D14, N8). Two writes can break a rule over the set:
 * add (at most 100, BR8) and deactivate (at least one active, BR6). Each takes this lock first, in its transaction.
 */
export const CATEGORY_SET_LOCK_KEY = 80_170_008;

const ITEM_SELECT = { id: true, name: true, sort_order: true, is_active: true } as const;

// S26, L139, E04: a name is typed text. A control character could forge a line in the activity log, and a NUL byte makes Postgres
// refuse the insert (a 500). The shared schema only trims, so the service refuses them with 422 on `name`.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const refuseControlCharacters = (name: string): void => {
    if (CONTROL_CHARACTERS.test(name)) {
        throw new ValidationError("Validasi gagal", [{ code: "custom", path: ["name"], message: "Nama Kategori tidak boleh memuat karakter kontrol." }]);
    }
};

const categoryNotFound = () => new NotFoundError("Kategori tidak ditemukan", "CATEGORY_NOT_FOUND");
const nameTaken = () => new ConflictError("Nama Kategori sudah dipakai.", "CATEGORY_NAME_TAKEN", { field: "name" });

/**
 * `pg_advisory_xact_lock` ends with the transaction. A tagged template only (D04). The function returns `void`, which the pg
 * adapter cannot read, so the result is cast to text.
 */
const lockCategorySet = (tx: Prisma.TransactionClient) => tx.$queryRaw`SELECT pg_advisory_xact_lock(${CATEGORY_SET_LOCK_KEY}::bigint)::text AS locked`;

/** Every category, active and inactive, in form order: `sort_order`, then `name` (BR4, AC18). At most 100 rows, so no paging. */
export async function listCategories(): Promise<ResponseCategoryListDTO> {
    const items = await prisma.category.findMany({
        select: ITEM_SELECT,
        orderBy: [{ sort_order: "asc" }, { name: "asc" }],
        take: CATEGORY_LIMIT,
    });
    return { items, limit: CATEGORY_LIMIT };
}

/**
 * Add a category (BR2 to BR4, BR8). Inside the set lock: count the rows, then insert. Without `sort_order` the new row gets the
 * highest number plus 1, and 999 when the highest is 999 (equal numbers are allowed). A P2002 on the name index is 409 `CATEGORY_NAME_TAKEN`.
 * The controller writes the activity log.
 */
export async function addCategory(body: RequestCategoryCreateDTO): Promise<ResponseCategoryItemDTO> {
    refuseControlCharacters(body.name.trim());
    try {
        return await prisma.$transaction(async (tx) => {
            await lockCategorySet(tx);
            const total = await tx.category.count();
            if (total >= CATEGORY_LIMIT) {
                throw new ConflictError(`Jumlah kategori sudah mencapai batas ${CATEGORY_LIMIT}.`, "CATEGORY_LIMIT_REACHED");
            }
            let sortOrder = body.sort_order;
            if (sortOrder === undefined) {
                const highest = await tx.category.aggregate({ _max: { sort_order: true } });
                sortOrder = Math.min((highest._max.sort_order ?? 0) + 1, CATEGORY_SORT_ORDER_MAX);
            }
            return tx.category.create({ data: { name: body.name.trim(), sort_order: sortOrder }, select: ITEM_SELECT });
        }, TX_OPTIONS);
    } catch (error) {
        if (isPrismaUniqueError(error)) throw nameTaken();
        throw error;
    }
}

/** What an update tells the controller: the answer, the values before, and whether a write happened (flow.md → Rename and reorder). */
export type UpdateCategoryResult = {
    category: ResponseCategoryItemDTO;
    before: { name: string; sort_order: number };
    changed: boolean;
};

/**
 * Rename and reorder (BR5). Values equal to the stored ones after trim are a no-op: no write, no log row. A rename to the same name in
 * other case changes the row and passes the unique index (AC9). One write, so no transaction (D03) and no lock.
 */
export async function updateCategory(id: string, body: RequestCategoryUpdateDTO): Promise<UpdateCategoryResult> {
    if (body.name !== undefined) refuseControlCharacters(body.name.trim());
    const current = await prisma.category.findUnique({ where: { id }, select: ITEM_SELECT });
    if (!current) throw categoryNotFound();
    const before = { name: current.name, sort_order: current.sort_order };
    const name = body.name?.trim() ?? current.name;
    const sortOrder = body.sort_order ?? current.sort_order;
    if (name === current.name && sortOrder === current.sort_order) return { category: current, before, changed: false };
    try {
        const category = await prisma.category.update({ where: { id }, data: { name, sort_order: sortOrder }, select: ITEM_SELECT });
        return { category, before, changed: true };
    } catch (error) {
        if (isPrismaUniqueError(error)) throw nameTaken();
        if (isPrismaNotFoundError(error)) throw categoryNotFound();
        throw error;
    }
}

/** An action answer: the row after the action, and whether the flag changed (A2: a repeat is a no-op). */
export type CategoryFlagResult = { category: ResponseCategoryItemDTO; changed: boolean };

/**
 * Deactivate (BR6, BR7). Inside the set lock: read the row, answer the row when it is inactive already, refuse when it is the
 * last active one, then update. Two parallel deactivations of the last two active rows run one after the other (AC14).
 */
export async function deactivateCategory(id: string): Promise<CategoryFlagResult> {
    return prisma.$transaction(async (tx) => {
        await lockCategorySet(tx);
        const current = await tx.category.findUnique({ where: { id }, select: ITEM_SELECT });
        if (!current) throw categoryNotFound();
        if (!current.is_active) return { category: current, changed: false };
        const active = await tx.category.count({ where: { is_active: true } });
        if (active <= 1) throw new ConflictError("Minimal satu kategori harus aktif.", "CATEGORY_LAST_ACTIVE");
        const category = await tx.category.update({ where: { id }, data: { is_active: false }, select: ITEM_SELECT });
        return { category, changed: true };
    }, TX_OPTIONS);
}

/** Activate. It can break no set rule, so it takes no lock. An active row answers with no write (A2). */
export async function activateCategory(id: string): Promise<CategoryFlagResult> {
    const current = await prisma.category.findUnique({ where: { id }, select: ITEM_SELECT });
    if (!current) throw categoryNotFound();
    if (current.is_active) return { category: current, changed: false };
    try {
        const category = await prisma.category.update({ where: { id }, data: { is_active: true }, select: ITEM_SELECT });
        return { category, changed: true };
    } catch (error) {
        if (isPrismaNotFoundError(error)) throw categoryNotFound();
        throw error;
    }
}

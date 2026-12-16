import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { listDepartments, renameDepartment } from "../../modules/application/department/department.service.js";
import { ResponseDepartmentSchema } from "../../modules/application/department/department.schema.js";

// Fixture prefix `dsv-`: cleanup deletes only these rows.
const query = (overrides: Partial<Parameters<typeof listDepartments>[0]> = {}) => ({ page: 1, take: 20, search: "dsv-", ...overrides });

const seed = async () => {
    await prisma.department.createMany({
        data: [
            { slug: "dsv-gudang", display_name: "Gudang Pusat" },
            { slug: "dsv-finance", display_name: null },
            { slug: "dsv-it", display_name: "Teknologi" },
            { slug: "dsv-hrd", display_name: null },
        ],
    });
};

beforeEach(seed);
afterEach(async () => {
    await prisma.department.deleteMany({ where: { slug: { startsWith: "dsv-" } } });
});

describe("listDepartments", () => {
    test("orders by slug ascending and answers the paged envelope", async () => {
        const result = await listDepartments(query());

        expect(result.items.map((item) => item.slug)).toEqual(["dsv-finance", "dsv-gudang", "dsv-hrd", "dsv-it"]);
        expect(result).toMatchObject({ total: 4, page: 1, take: 20 });
        expect(result.query).toEqual(query());
        for (const item of result.items) expect(ResponseDepartmentSchema.safeParse(item).success).toBe(true);
    });

    test("items name id, slug, display_name, and created_at only", async () => {
        const [item] = (await listDepartments(query({ search: "dsv-gudang" }))).items;

        expect(Object.keys(item!).sort()).toEqual(["created_at", "display_name", "id", "slug"]);
        expect(item).toMatchObject({ slug: "dsv-gudang", display_name: "Gudang Pusat" });
        expect(item!.created_at).toBeInstanceOf(Date);
    });

    test("search matches the slug and the display name, without regard to case", async () => {
        expect((await listDepartments(query({ search: "DSV-FIN" }))).items.map((item) => item.slug)).toEqual(["dsv-finance"]);
        expect((await listDepartments(query({ search: "teknologi" }))).items.map((item) => item.slug)).toEqual(["dsv-it"]);
    });

    test("search without a match gives an empty page and total 0", async () => {
        expect(await listDepartments(query({ search: "dsv-nothing-matches" }))).toMatchObject({ items: [], total: 0 });
    });

    test("page and take cut the fixed order, and total counts every match", async () => {
        const second = await listDepartments(query({ page: 2, take: 3 }));

        expect(second.items.map((item) => item.slug)).toEqual(["dsv-it"]);
        expect(second).toMatchObject({ total: 4, page: 2, take: 3 });
    });

    test("equal slugs cannot exist, so the order is stable between pages", async () => {
        const first = await listDepartments(query({ page: 1, take: 2 }));
        const second = await listDepartments(query({ page: 2, take: 2 }));

        expect([...first.items, ...second.items].map((item) => item.slug)).toEqual(["dsv-finance", "dsv-gudang", "dsv-hrd", "dsv-it"]);
    });
});

describe("renameDepartment", () => {
    test("AC13: sets the trimmed display name and keeps the other rows", async () => {
        const result = await renameDepartment("dsv-finance", { display_name: "  Keuangan  " });

        expect(result).toMatchObject({ slug: "dsv-finance", display_name: "Keuangan" });
        expect(ResponseDepartmentSchema.safeParse(result).success).toBe(true);
        expect((await prisma.department.findUniqueOrThrow({ where: { slug: "dsv-finance" } })).display_name).toBe("Keuangan");
        expect((await prisma.department.findUniqueOrThrow({ where: { slug: "dsv-gudang" } })).display_name).toBe("Gudang Pusat");
        expect((await prisma.department.findUniqueOrThrow({ where: { slug: "dsv-hrd" } })).display_name).toBeNull();
    });

    test("an unknown slug gives NotFoundError", async () => {
        await expect(renameDepartment("dsv-unknown", { display_name: "X" })).rejects.toMatchObject({ statusCode: 404, code: "NOT_FOUND" });
    });
});

-- AlterTable
ALTER TABLE "categories" ALTER COLUMN "sort_order" SET DEFAULT 1;

-- CreateTable
CREATE TABLE "holidays" (
    "date" DATE NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("date")
);

-- Hand SQL (slice S8, docs/modules/holiday/data.md, docs/modules/category/data.md): named CHECKs (D13).
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_name_not_blank" CHECK (btrim("name") <> '');
ALTER TABLE "categories" ADD CONSTRAINT "categories_sort_order_range" CHECK ("sort_order" BETWEEN 1 AND 999);

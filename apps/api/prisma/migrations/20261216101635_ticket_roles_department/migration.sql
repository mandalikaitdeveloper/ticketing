-- CreateTable
CREATE TABLE "departments" (
    "id" TEXT NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "display_name" VARCHAR(200),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "persons" (
    "id" TEXT NOT NULL,
    "sub" VARCHAR(64) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "is_system" BOOLEAN NOT NULL,
    "department_id" TEXT,
    "position" VARCHAR(100),
    "holds_requester_key" BOOLEAN NOT NULL,
    "holds_it_staff_key" BOOLEAN NOT NULL,
    "holds_it_admin_key" BOOLEAN NOT NULL,
    "last_login_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "persons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "departments_slug_key" ON "departments"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "persons_sub_key" ON "persons"("sub");

-- CreateIndex
CREATE INDEX "persons_department_id_idx" ON "persons"("department_id");

-- AddForeignKey
ALTER TABLE "persons" ADD CONSTRAINT "persons_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand SQL (plan N6, L131): the blank check uses a character class, so a value of spaces or tabs fails.
ALTER TABLE "departments" ADD CONSTRAINT "departments_slug_not_blank"
  CHECK ("slug" ~ '[^[:space:]]');
ALTER TABLE "departments" ADD CONSTRAINT "departments_display_name_not_blank"
  CHECK ("display_name" IS NULL OR "display_name" ~ '[^[:space:]]');
ALTER TABLE "persons" ADD CONSTRAINT "persons_sub_not_blank"
  CHECK ("sub" ~ '[^[:space:]]');
ALTER TABLE "persons" ADD CONSTRAINT "persons_name_not_blank"
  CHECK ("name" ~ '[^[:space:]]');
ALTER TABLE "categories" ADD CONSTRAINT "categories_name_not_blank"
  CHECK ("name" ~ '[^[:space:]]');

-- Hand SQL: unique name, case-insensitive. Prisma cannot declare an expression index.
CREATE UNIQUE INDEX "categories_name_lower_key" ON "categories" (lower("name"));

-- Seed: the five initial categories of BR17, all active. No department and no person row.
INSERT INTO "categories" ("id", "name", "sort_order", "is_active", "created_at", "updated_at") VALUES
  (gen_random_uuid()::text, 'Akun dan akses', 1, true, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC'),
  (gen_random_uuid()::text, 'Aplikasi', 2, true, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC'),
  (gen_random_uuid()::text, 'Jaringan', 3, true, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC'),
  (gen_random_uuid()::text, 'Perangkat kerja', 4, true, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC'),
  (gen_random_uuid()::text, 'Lainnya', 5, true, NOW() AT TIME ZONE 'UTC', NOW() AT TIME ZONE 'UTC')
ON CONFLICT DO NOTHING;

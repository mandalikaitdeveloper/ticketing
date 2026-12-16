-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('new', 'in_progress', 'waiting_requester', 'resolved', 'closed', 'rejected', 'cancelled');

-- CreateEnum
CREATE TYPE "TicketType" AS ENUM ('incident', 'service', 'access', 'project');

-- CreateEnum
CREATE TYPE "TicketPriority" AS ENUM ('high', 'medium', 'low');

-- CreateEnum
CREATE TYPE "TicketChangeType" AS ENUM ('created', 'edited', 'cancelled');

-- CreateTable
CREATE TABLE "tickets" (
    "number" SERIAL NOT NULL,
    "requester_id" TEXT NOT NULL,
    "department_id" TEXT,
    "category_id" TEXT NOT NULL,
    "type" "TicketType" NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(4000) NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'new',
    "priority" "TicketPriority",
    "target_at" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "idempotency_key" UUID NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("number")
);

-- CreateTable
CREATE TABLE "ticket_changes" (
    "id" SERIAL NOT NULL,
    "ticket_number" INTEGER NOT NULL,
    "type" "TicketChangeType" NOT NULL,
    "version" INTEGER NOT NULL,
    "actor_id" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tickets_requester_id_updated_at_number_idx" ON "tickets"("requester_id", "updated_at", "number");

-- CreateIndex
CREATE INDEX "tickets_department_id_idx" ON "tickets"("department_id");

-- CreateIndex
CREATE INDEX "tickets_category_id_idx" ON "tickets"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_requester_id_idempotency_key_key" ON "tickets"("requester_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "ticket_changes_actor_id_idx" ON "ticket_changes"("actor_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_changes_ticket_number_version_key" ON "ticket_changes"("ticket_number", "version");

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_changes" ADD CONSTRAINT "ticket_changes_ticket_number_fkey" FOREIGN KEY ("ticket_number") REFERENCES "tickets"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_changes" ADD CONSTRAINT "ticket_changes_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand SQL: named CHECK constraints (D13). The blank test uses [[:space:]] (L131). No row is inserted.
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_title_not_blank" CHECK ("title" ~ '[^[:space:]]');

ALTER TABLE "tickets" ADD CONSTRAINT "tickets_description_not_blank" CHECK ("description" ~ '[^[:space:]]');

ALTER TABLE "tickets" ADD CONSTRAINT "tickets_version_positive" CHECK ("version" >= 1);

ALTER TABLE "tickets" ADD CONSTRAINT "tickets_request_hash_format" CHECK ("request_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "ticket_changes" ADD CONSTRAINT "ticket_changes_version_positive" CHECK ("version" >= 1);

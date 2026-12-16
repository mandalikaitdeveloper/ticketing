-- CreateEnum
CREATE TYPE "TicketAttachmentKind" AS ENUM ('pdf', 'jpg', 'png', 'txt');

-- CreateEnum
CREATE TYPE "TicketSenderRole" AS ENUM ('requester', 'it_staff', 'it_admin');

-- CreateEnum
CREATE TYPE "StorageCleanupReason" AS ENUM ('orphan_upload', 'deleted_item');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TicketChangeType" ADD VALUE 'replied';
ALTER TYPE "TicketChangeType" ADD VALUE 'reply_deleted';
ALTER TYPE "TicketChangeType" ADD VALUE 'attachment_deleted';

-- CreateTable
CREATE TABLE "ticket_replies" (
    "id" TEXT NOT NULL,
    "ticket_number" INTEGER NOT NULL,
    "sender_id" TEXT NOT NULL,
    "sender_role" "TicketSenderRole" NOT NULL,
    "body" VARCHAR(2000),
    "version" INTEGER NOT NULL,
    "idempotency_key" UUID NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_attachments" (
    "id" TEXT NOT NULL,
    "ticket_number" INTEGER NOT NULL,
    "reply_id" TEXT,
    "position" INTEGER NOT NULL,
    "object_key" VARCHAR(100) NOT NULL,
    "kind" "TicketAttachmentKind" NOT NULL,
    "original_name" VARCHAR(255),
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_attachment_links" (
    "id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "person_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_attachment_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "storage_cleanup" (
    "id" TEXT NOT NULL,
    "object_key" VARCHAR(100) NOT NULL,
    "reason" "StorageCleanupReason" NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "storage_cleanup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ticket_replies_ticket_number_version_key" ON "ticket_replies"("ticket_number", "version");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_replies_sender_id_idempotency_key_key" ON "ticket_replies"("sender_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_replies_id_ticket_number_key" ON "ticket_replies"("id", "ticket_number");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_attachments_object_key_key" ON "ticket_attachments"("object_key");

-- CreateIndex
CREATE INDEX "ticket_attachments_ticket_number_idx" ON "ticket_attachments"("ticket_number");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_attachments_reply_id_position_key" ON "ticket_attachments"("reply_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_attachments_create_position_key" ON "ticket_attachments"("ticket_number", "position") WHERE (reply_id IS NULL);

-- CreateIndex
CREATE INDEX "ticket_attachment_links_attachment_id_created_at_idx" ON "ticket_attachment_links"("attachment_id", "created_at");

-- CreateIndex
CREATE INDEX "ticket_attachment_links_person_id_idx" ON "ticket_attachment_links"("person_id");

-- CreateIndex
CREATE UNIQUE INDEX "storage_cleanup_object_key_key" ON "storage_cleanup"("object_key");

-- CreateIndex
CREATE INDEX "storage_cleanup_attempts_created_at_idx" ON "storage_cleanup"("attempts", "created_at");

-- AddForeignKey
ALTER TABLE "ticket_replies" ADD CONSTRAINT "ticket_replies_ticket_number_fkey" FOREIGN KEY ("ticket_number") REFERENCES "tickets"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_replies" ADD CONSTRAINT "ticket_replies_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_ticket_number_fkey" FOREIGN KEY ("ticket_number") REFERENCES "tickets"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_reply_id_ticket_number_fkey" FOREIGN KEY ("reply_id", "ticket_number") REFERENCES "ticket_replies"("id", "ticket_number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_attachment_links" ADD CONSTRAINT "ticket_attachment_links_attachment_id_fkey" FOREIGN KEY ("attachment_id") REFERENCES "ticket_attachments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_attachment_links" ADD CONSTRAINT "ticket_attachment_links_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand SQL: named CHECK constraints (D13). The blank test uses [[:space:]] (L131). No row is inserted.
ALTER TABLE "ticket_replies" ADD CONSTRAINT "ticket_replies_version_min" CHECK ("version" >= 2);

ALTER TABLE "ticket_replies" ADD CONSTRAINT "ticket_replies_body_not_blank" CHECK ("body" IS NULL OR "body" ~ '[^[:space:]]');

ALTER TABLE "ticket_replies" ADD CONSTRAINT "ticket_replies_body_deleted_pair" CHECK (("deleted_at" IS NULL) = ("body" IS NOT NULL));

ALTER TABLE "ticket_replies" ADD CONSTRAINT "ticket_replies_request_hash_format" CHECK ("request_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_position_range" CHECK ("position" BETWEEN 1 AND 3);

ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_size_range" CHECK ("size_bytes" BETWEEN 1 AND 5242880);

ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_name_deleted_pair" CHECK (("deleted_at" IS NULL) = ("original_name" IS NOT NULL));

ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_name_not_blank" CHECK ("original_name" IS NULL OR "original_name" ~ '[^[:space:]]');

ALTER TABLE "storage_cleanup" ADD CONSTRAINT "storage_cleanup_attempts_nonneg" CHECK ("attempts" >= 0);

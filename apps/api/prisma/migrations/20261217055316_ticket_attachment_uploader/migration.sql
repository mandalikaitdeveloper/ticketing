-- reply BR31 (decision 2026-12-17, docs/prd/frm-it-03-rev01.md section 2 item 2): each attachment stores its uploader.
-- Three steps in one migration: add the column as nullable, backfill it from the source the code used before, then require it.
-- Ticketing has no production data yet, so one migration is safe; the backfill still covers every existing row.

-- AlterTable
ALTER TABLE "ticket_attachments" ADD COLUMN "uploader_id" TEXT;

-- Backfill 1: a file of a reply was uploaded by the sender of that reply.
UPDATE "ticket_attachments" AS a
SET "uploader_id" = r."sender_id"
FROM "ticket_replies" AS r
WHERE a."uploader_id" IS NULL
  AND a."reply_id" = r."id"
  AND a."ticket_number" = r."ticket_number";

-- Backfill 2: a file of the ticket create (no reply) was uploaded by the requester of the ticket.
UPDATE "ticket_attachments" AS a
SET "uploader_id" = t."requester_id"
FROM "tickets" AS t
WHERE a."uploader_id" IS NULL
  AND a."reply_id" IS NULL
  AND a."ticket_number" = t."number";

-- Stop with the count when a row has no uploader. SET NOT NULL would fail too, but without the count.
DO $$
DECLARE missing integer;
BEGIN
  SELECT count(*) INTO missing FROM "ticket_attachments" WHERE "uploader_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'ticket_attachments: % row(s) have no uploader after the backfill', missing;
  END IF;
END $$;

ALTER TABLE "ticket_attachments" ALTER COLUMN "uploader_id" SET NOT NULL;

-- CreateIndex
CREATE INDEX "ticket_attachments_uploader_id_idx" ON "ticket_attachments"("uploader_id");

-- AddForeignKey
ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_uploader_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

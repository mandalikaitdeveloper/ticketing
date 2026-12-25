-- CreateTable
CREATE TABLE "ticket_boards" (
    "ticket_number" INTEGER NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_boards_pkey" PRIMARY KEY ("ticket_number")
);

-- CreateTable
CREATE TABLE "ticket_board_columns" (
    "id" TEXT NOT NULL,
    "ticket_number" INTEGER NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "position" INTEGER NOT NULL,
    "is_done" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ticket_board_columns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_board_cards" (
    "id" TEXT NOT NULL,
    "ticket_number" INTEGER NOT NULL,
    "column_id" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "notes" VARCHAR(2000) NOT NULL DEFAULT '',
    "target_date" DATE,
    "assignee_id" TEXT,
    "position" INTEGER NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "updated_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ticket_board_cards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ticket_boards_created_by_id_idx" ON "ticket_boards"("created_by_id");

-- CreateIndex
CREATE INDEX "ticket_board_columns_ticket_number_position_idx" ON "ticket_board_columns"("ticket_number", "position");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_board_columns_id_ticket_number_key" ON "ticket_board_columns"("id", "ticket_number");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_board_columns_one_done" ON "ticket_board_columns"("ticket_number") WHERE (is_done);

-- CreateIndex
CREATE INDEX "ticket_board_cards_column_id_position_idx" ON "ticket_board_cards"("column_id", "position");

-- CreateIndex
CREATE INDEX "ticket_board_cards_ticket_number_idx" ON "ticket_board_cards"("ticket_number");

-- CreateIndex
CREATE INDEX "ticket_board_cards_assignee_id_idx" ON "ticket_board_cards"("assignee_id");

-- CreateIndex
CREATE INDEX "ticket_board_cards_created_by_id_idx" ON "ticket_board_cards"("created_by_id");

-- CreateIndex
CREATE INDEX "ticket_board_cards_updated_by_id_idx" ON "ticket_board_cards"("updated_by_id");

-- AddForeignKey
ALTER TABLE "ticket_boards" ADD CONSTRAINT "ticket_boards_ticket_number_fkey" FOREIGN KEY ("ticket_number") REFERENCES "tickets"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_boards" ADD CONSTRAINT "ticket_boards_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_board_columns" ADD CONSTRAINT "ticket_board_columns_ticket_number_fkey" FOREIGN KEY ("ticket_number") REFERENCES "ticket_boards"("ticket_number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_board_cards" ADD CONSTRAINT "ticket_board_cards_column_id_ticket_number_fkey" FOREIGN KEY ("column_id", "ticket_number") REFERENCES "ticket_board_columns"("id", "ticket_number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_board_cards" ADD CONSTRAINT "ticket_board_cards_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_board_cards" ADD CONSTRAINT "ticket_board_cards_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_board_cards" ADD CONSTRAINT "ticket_board_cards_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand SQL (Prisma cannot express it, L014): the expression unique and the CHECKs of data.md.
-- CreateIndex
CREATE UNIQUE INDEX "ticket_board_columns_name_ci" ON "ticket_board_columns" ("ticket_number", lower("name"));

-- AddCheck
ALTER TABLE "ticket_board_columns" ADD CONSTRAINT "ticket_board_columns_name_not_blank" CHECK ("name" ~ '[^[:space:]]');
ALTER TABLE "ticket_board_columns" ADD CONSTRAINT "ticket_board_columns_position_range" CHECK ("position" BETWEEN 0 AND 9);
ALTER TABLE "ticket_board_cards" ADD CONSTRAINT "ticket_board_cards_title_not_blank" CHECK ("title" ~ '[^[:space:]]');
ALTER TABLE "ticket_board_cards" ADD CONSTRAINT "ticket_board_cards_position_range" CHECK ("position" BETWEEN 0 AND 199);


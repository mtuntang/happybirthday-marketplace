-- AlterTable
ALTER TABLE "Card" ADD COLUMN     "viaCard" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Tally" (
    "day" DATE NOT NULL,
    "event" TEXT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "Tally_pkey" PRIMARY KEY ("day","event")
);

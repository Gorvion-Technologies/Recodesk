-- CreateEnum
CREATE TYPE "CollectionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "Collection" ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewerNote" TEXT,
ADD COLUMN     "status" "CollectionStatus" NOT NULL DEFAULT 'APPROVED';

-- CreateIndex
CREATE INDEX "Collection_status_idx" ON "Collection"("status");

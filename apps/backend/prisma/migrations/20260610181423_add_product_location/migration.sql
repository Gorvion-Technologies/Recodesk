-- CreateEnum
CREATE TYPE "Product" AS ENUM ('HDFC', 'HERO', 'CWC', 'OTHERS');

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "location" TEXT,
ADD COLUMN     "product" "Product" NOT NULL DEFAULT 'OTHERS';

-- CreateIndex
CREATE INDEX "Customer_product_idx" ON "Customer"("product");

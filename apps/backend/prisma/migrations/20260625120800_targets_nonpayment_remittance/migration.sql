-- CreateEnum
CREATE TYPE "NonPaymentReason" AS ENUM ('NOT_AVAILABLE', 'REFUSED', 'FINANCIAL_DIFFICULTY', 'PARTIAL_PROMISE', 'DISPUTE', 'RELOCATED', 'OTHER');

-- CreateEnum
CREATE TYPE "RemittanceStatus" AS ENUM ('PENDING', 'RECOVERED');

-- CreateTable
CREATE TABLE "MonthlyTarget" (
    "id" TEXT NOT NULL,
    "collectorId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "targetAmount" DECIMAL(12,2) NOT NULL,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NonPaymentReport" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "collectorId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "reason" "NonPaymentReason" NOT NULL DEFAULT 'OTHER',
    "note" TEXT,
    "promisedToPayAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NonPaymentReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Remittance" (
    "id" TEXT NOT NULL,
    "collectorId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "collectedAmount" DECIMAL(12,2) NOT NULL,
    "handedOverAmount" DECIMAL(12,2) NOT NULL,
    "retainedAmount" DECIMAL(12,2) NOT NULL,
    "note" TEXT,
    "status" "RemittanceStatus" NOT NULL DEFAULT 'PENDING',
    "recoveredAt" TIMESTAMP(3),
    "recoveredNote" TEXT,
    "createdById" TEXT NOT NULL,
    "remittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Remittance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MonthlyTarget_collectorId_idx" ON "MonthlyTarget"("collectorId");

-- CreateIndex
CREATE INDEX "MonthlyTarget_year_month_idx" ON "MonthlyTarget"("year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlyTarget_collectorId_year_month_key" ON "MonthlyTarget"("collectorId", "year", "month");

-- CreateIndex
CREATE INDEX "NonPaymentReport_collectorId_year_month_idx" ON "NonPaymentReport"("collectorId", "year", "month");

-- CreateIndex
CREATE INDEX "NonPaymentReport_customerId_idx" ON "NonPaymentReport"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "NonPaymentReport_customerId_year_month_key" ON "NonPaymentReport"("customerId", "year", "month");

-- CreateIndex
CREATE INDEX "Remittance_collectorId_idx" ON "Remittance"("collectorId");

-- CreateIndex
CREATE INDEX "Remittance_year_month_idx" ON "Remittance"("year", "month");

-- CreateIndex
CREATE INDEX "Remittance_status_idx" ON "Remittance"("status");

-- AddForeignKey
ALTER TABLE "MonthlyTarget" ADD CONSTRAINT "MonthlyTarget_collectorId_fkey" FOREIGN KEY ("collectorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyTarget" ADD CONSTRAINT "MonthlyTarget_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NonPaymentReport" ADD CONSTRAINT "NonPaymentReport_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NonPaymentReport" ADD CONSTRAINT "NonPaymentReport_collectorId_fkey" FOREIGN KEY ("collectorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NonPaymentReport" ADD CONSTRAINT "NonPaymentReport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Remittance" ADD CONSTRAINT "Remittance_collectorId_fkey" FOREIGN KEY ("collectorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Remittance" ADD CONSTRAINT "Remittance_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
